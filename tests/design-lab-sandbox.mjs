// Run against the built app with all external traffic intercepted. No real login,
// Stripe, Supabase, analytics or Resend calls are allowed in this test.
import { strict as assert } from 'node:assert';
import { chromium } from 'playwright-core';

const browser = await chromium.launch({ channel: 'chrome', headless: true });
const origin = 'http://127.0.0.1:4173';
const token = 'a'.repeat(64);
const checkout = 'https://checkout.stripe.com/c/pay/cs_test_mock';
const headers = {
  'access-control-allow-origin': origin, 'access-control-allow-methods': 'POST, OPTIONS',
  'access-control-allow-headers': '*',
};
const page = await browser.newPage({viewport: {width:1440,height:1000}, serviceWorkers: 'block'});
page.setDefaultTimeout(30000);
const uploads = [];
const calls = [];
let status = 'pending';
try {
  await page.addInitScript(() => {
    if (location.pathname==='/preview-frame' || window.self !== window.top) { localStorage.clear(); return; }
    localStorage.setItem('sb-hpwyafqbadlkschxnple-auth-token', JSON.stringify({
      access_token:'mock', refresh_token:'mock', token_type:'bearer',
      expires_at: Math.floor(Date.now()/1000)+3600, user:{id:'mock', email:'tester@example.invalid'},
    }));
  });
  await page.route('**/*', async route => {
    const request = route.request();
    const url = new URL(request.url());
    if (url.pathname === '/preview-frame') {
      return route.fulfill({contentType:'text/html',body:'<iframe width="1200" height="850" src="/designlab"></iframe>'});
    }
    if (url.pathname === '/auth/v1/token') {
      const cors = {...headers,'access-control-allow-headers': request.headers()['access-control-request-headers'] || '*'};
      if (request.method()==='OPTIONS') return route.fulfill({status:204,headers:cors});
      return route.fulfill({headers:cors,json:{access_token:'mock',refresh_token:'mock',expires_in:3600,token_type:'bearer',user:{id:'mock',email:'tester@example.invalid'}}});
    }
    if (url.pathname.includes('/functions/v1/')) {
      const cors = {...headers,'access-control-allow-headers': request.headers()['access-control-request-headers'] || 'authorization,apikey,content-type,x-client-info'};
      if (request.method() === 'OPTIONS') return route.fulfill({status:204,headers:cors});
      if (url.pathname.endsWith('/submit-design-order')) {
        const form = await new Response(request.postDataBuffer(), {headers:{'Content-Type':request.headers()['content-type']}}).formData();
        uploads.push(form);
        return route.fulfill({headers:cors,json:{success:true,test:true,token,order_number:'TEST-UC-1',message:'Test saved'}});
      }
      if (url.pathname.endsWith('/order-payment')) {
        const body = request.postDataJSON();
        calls.push(body);
        return route.fulfill({headers:cors,json:body.action==='checkout' ? {url:checkout} : {
          payment:{order_number:'TEST-UC-1',order_kind:'group',amount_minor:300000,currency:'aed',status,environment:'sandbox',checkout_ready:true},
        }});
      }
      return route.abort();
    }
    if (url.origin===origin) return route.continue();
    if (request.url()===checkout) return route.fulfill({contentType:'text/html',body:'Mock Stripe'});
    return route.abort();
  });
  await page.goto(origin+'/designlab');
  await page.getByRole('button',{name:/start an order/i}).click();
  for (const [name,value] of Object.entries({school:'Test Studio',email:'tester@example.invalid',phone:'+971500000000',area:'Dubai'})) {
    await page.locator('input[name="'+name+'"]').fill(value);
  }
  await page.getByRole('button',{name:/continue to stripe test/i}).click();
  await page.waitForURL(checkout);
  assert.equal(uploads.length,1);
  assert.equal(uploads[0].has('payload'),false);
  const order=JSON.parse(uploads[0].get('sandbox_payload'));
  assert.equal(order.total_amount,3000);
  const pdf=await uploads[0].get('pdf').text();
  for (const label of ['FRONT','LEFT','RIGHT','BACK','TEST ONLY - DO NOT MANUFACTURE']) assert(pdf.includes(label),label);
  assert.deepEqual(calls,[{action:'checkout',token}]);
  console.log('Standard order, four-view test PDF and immediate redirect passed');
  await page.goto(origin+'/pay/cancel#'+token);
  await page.getByRole('button',{name:/retry stripe checkout/i}).click();
  await page.waitForURL(checkout);
  assert.equal(uploads.length,1);
  assert.deepEqual(calls.at(-1),{action:'checkout',token});
  console.log('Cancellation reused the same private payment without a second submission');
  await page.setViewportSize({width:390,height:844});
  await page.goto(origin+'/pay/success#'+token);
  await page.getByText(/awaiting payment confirmation/i).waitFor();
  assert.equal(await page.getByText(/test payment successful/i).count(),0);
  status='paid';
  await page.getByText(/test payment successful/i).waitFor();
  await page.reload();
  await page.getByText(/test payment successful/i).waitFor();
  assert.equal(await page.getByRole('button',{name:/pay securely/i}).count(),0);
  assert.equal(calls.filter(x=>x.action==='checkout').length,2);
  console.log('Mobile return stayed pending until server reported paid. Refresh did not retry checkout.');
  status='pending';
  await page.setViewportSize({width:1440,height:1000});
  await page.goto(origin+'/preview-frame');

  const frame=page.frameLocator('iframe');
  await frame.getByRole('button',{name:/start an order/i}).waitFor();

  await frame.getByRole('spinbutton').fill('30');
  await frame.getByRole('button',{name:/designs/i}).click();
  await frame.locator('.position-grid button').filter({hasText:/inside lining/i}).click();
  await frame.getByLabel('Custom text',{exact:true}).fill('TEAM');
  await frame.getByRole('button',{name:'ADD',exact:true}).click();
  await frame.locator('.object-inspector .font-choices button').filter({hasText:'Winner'}).click();
  await frame.locator('.outline-width button').filter({hasText:'BOLD'}).click();
  await frame.getByRole('button',{name:/start an order/i}).click();
  await frame.getByLabel('Email',{exact:true}).fill('tester@example.invalid');
  await frame.getByLabel('Password',{exact:true}).fill('mock-only');
  await frame.getByRole('button',{name:/sign in & continue/i}).click();
  await frame.getByText(/30 × Heavyweight/).waitFor();
  for (const [name,value] of Object.entries({school:'Test Studio',phone:'+971500000000',area:'Dubai'})) {
    await frame.locator('input[name="'+name+'"]').fill(value);
  }
  await frame.getByRole('button',{name:/continue to stripe test/i}).click();
  const link=frame.getByRole('link',{name:/open stripe in a new tab/i});
  await link.waitFor();
  assert.equal(await link.getAttribute('target'),'_blank');
  assert.equal(await link.getAttribute('href'),checkout);
  assert.equal(uploads.length,2);
  const styled=JSON.parse(uploads[1].get('sandbox_payload'));
  assert.equal(styled.total_amount,4050);
  const mark=styled.design_config.decorations[0];
  assert.deepEqual([mark.placement,mark.value,mark.font,mark.outlineWidth],['inside-lining','TEAM','winner',4]);
  console.log('Embedded login preserved design quantity and offered standalone Stripe checkout.');
} catch(error) {
  console.error((await page.locator('body').innerText()).slice(-700));
  throw error;
} finally {
  await browser.close();
}
