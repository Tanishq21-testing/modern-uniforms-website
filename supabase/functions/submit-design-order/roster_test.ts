import { roster } from './roster.ts';
import { strict as assert } from 'node:assert';

Deno.test('50 garments, quoted names and case-normalized verified addresses',()=>{
  const rows=Array.from({length:50},(_,i)=>`"Doe, ${i}",M,Student${i}@example.org`);
  const list=roster(['Name,Size,Email',...rows].join('\r\n'),50);
  assert.equal(list.length,50);
  assert.deepEqual(list[49],{size:'M',email:'student49@example.org'});
});
Deno.test('invalid rosters cannot create dues',()=>{
  for (const raw of ['Email,Size\na@x.org,M\nA@x.org,S','Email,Size\na@x.org,M',
    'Size,Name\nS,A\nM,B','Size,Email\n,a@x.org\nL,b@x.org','Size,Email\nM,a@x.org\nL,b',
    'Size,Email\nM,a@x.org\n"L,b@x.org']) assert.throws(()=>roster(raw,2));
});
