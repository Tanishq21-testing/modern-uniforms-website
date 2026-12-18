import { useAuth } from '@/hooks/useAuth';
import { supabase } from '@/integrations/supabase/client';
import { checkoutReady, openCheckout } from '@/lib/testCheckout';
// Checkout for the Design Lab: collects the customer's details, builds the four-view
// production PDF from a hidden copy of the garment, and sends everything to the
// submit-design-order function. The browser never touches the orders table or bucket.
import { useEffect, useRef, useState } from 'react';
import type { ChangeEvent, FormEvent, ReactNode } from 'react';
import { buildProductionPdf, captureGarmentViews } from './productionPdf';
import {
  MAX_ARTWORK_FILES,
  MIN_ORDER_QUANTITY,
  checkCustomer,
  checkCustomizationCsv,
  clearSubmissionId,
  collectArtworkFiles,
  sendDesignOrder,
  sandboxOrder,
  submissionIdFor,
} from './orderHelpers';
import type { CustomerDetails, CustomerErrors, UploadedArtwork } from './orderHelpers';

export type CaptureView = 'front' | 'left' | 'right' | 'back';
const CAPTURE_VIEWS: { id: CaptureView; label: string }[] = [
  { id: 'front', label: 'Front' },
  { id: 'left', label: 'Left' },
  { id: 'right', label: 'Right' },
  { id: 'back', label: 'Back' },
];

type DecorationLike = { id: string; kind: string; value: string; name: string };
type DesignLike = { product: 'hoodie' | 'varsity' | 'tshirt' | 'sweater'; quantity: number; decorations: DecorationLike[] };

type Props = {
  design: DesignLike;
  productCode: string;
  productName: string;
  unitPrice: number;
  total: number;
  /** The customer's original upload files, by decoration id, while this page stays open. */
  originals: Map<string, File>;
  renderView: (view: CaptureView) => ReactNode;
  onClose: () => void;
};

type Phase = 'form' | 'preparing' | 'sending' | 'done';
type OrderType = 'standard' | 'customized';

const FIELDS: { key: keyof CustomerDetails; label: string; type: string; autoComplete: string; placeholder: string }[] = [
  { key: 'school', label: 'School or company name', type: 'text', autoComplete: 'organization', placeholder: 'e.g. Dubai International School' },
  { key: 'email', label: 'Email', type: 'email', autoComplete: 'email', placeholder: 'you@example.com' },
  { key: 'phone', label: 'Phone', type: 'tel', autoComplete: 'tel', placeholder: '+971 50 000 0000' },
  { key: 'area', label: 'Delivery area', type: 'text', autoComplete: 'address-level2', placeholder: 'e.g. Al Barsha, Dubai' },
];

// Field names the order function uses, mapped to this form's fields.
const SERVER_FIELDS: Record<string, keyof CustomerDetails> = {
  'customer.school_or_company_name': 'school',
  'customer.contact_email': 'email',
  'customer.phone': 'phone',
  'customer.delivery_area': 'area',
};

const TEMPLATE_HREF = '/templates/uniform-customization-template.csv';

export default function OrderCheckout({ design, productCode, productName, unitPrice, total, originals, renderView, onClose }: Props) {
  const { user, loading } = useAuth();
  const [register, setRegister] = useState(false);
  const [confirmation, setConfirmation] = useState(false);
  const [loginBusy, setLoginBusy] = useState(false);
  const [loginError, setLoginError] = useState('');
  const [stripeUrl, setStripeUrl] = useState('');
  // On the live website, online payment is offered only once the order desk says it is switched on.
  const [payOnline, setPayOnline] = useState(false);
  useEffect(() => {
    let current = true;
    if (!sandboxOrder) checkoutReady().then(ready => { if (current) setPayOnline(ready); });
    return () => { current = false; };
  }, []);
  const [details, setDetails] = useState<CustomerDetails>({ school: '', email: '', phone: '', area: '' });
  const [errors, setErrors] = useState<CustomerErrors>({});
  const [orderType, setOrderType] = useState<OrderType>('standard');
  const [csv, setCsv] = useState<{ file: File; text: string; rows: number } | null>(null);
  const [split, setSplit] = useState(false);
  const [csvError, setCsvError] = useState<string | null>(null);
  const [phase, setPhase] = useState<Phase>('form');
  const [problem, setProblem] = useState<string | null>(null);
  const [failedOnce, setFailedOnce] = useState(false);
  const [saved, setSaved] = useState<{ orderNumber: string; message: string; token?: string; orderId?: string } | null>(null);
  const sending = useRef(false);
  const stage = useRef<HTMLDivElement>(null);
  const formRef = useRef<HTMLFormElement>(null);

  useEffect(() => {
    if (user?.email) setDetails(previous => previous.email ? previous : { ...previous, email: user.email! });
  }, [user?.email]);
  const busy = phase === 'preparing' || phase === 'sending';
  // Orders with a customization list, and very large totals, are always reviewed by the team first.
  const directPay = payOnline && orderType === 'standard' && total * 100 <= 99999999;
  const uploads: UploadedArtwork[] = design.decorations.filter((d) => d.kind === 'upload').map((d) => ({ id: d.id, name: d.name, dataUrl: d.value }));

  const close = () => {
    if (!busy) onClose();
  };

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !busy) onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [busy, onClose]);

  const setField = (key: keyof CustomerDetails, value: string) => {
    setDetails((current) => ({ ...current, [key]: value }));
    setErrors((current) => ({ ...current, [key]: undefined }));
    setProblem(null);
  };

  const chooseCsv = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    setCsv(null);
    if (!/\.csv$/i.test(file.name)) {
      setCsvError('Choose a .csv file. In Excel or Google Sheets, use "Save as" or "Download" and pick CSV.');
      return;
    }
    try {
      const text = await file.text();
      const check = checkCustomizationCsv(text, file.size);
      if (check.ok === false) {
        setCsvError(check.message);
        return;
      }
      setCsv({ file, text, rows: check.rowCount });
      setCsvError(null);
      setProblem(null);
    } catch {
      setCsvError('This file could not be read. Please choose it again.');
    }
  };

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (busy || sending.current) return;

    const fieldErrors = checkCustomer(details);
    setErrors(fieldErrors);
    let csvProblem: string | null = null;
    if (orderType === 'customized' && !csv) csvProblem = csvError ?? 'Attach your customization CSV, or choose the standard order.';
    if ((sandboxOrder || split) && orderType === 'customized' && csv && csv.rows !== design.quantity) csvProblem = 'Include one CSV row per garment.';
    setCsvError(csvProblem);
    const firstInvalid = FIELDS.find((field) => fieldErrors[field.key]);
    if (firstInvalid || csvProblem) {
      setProblem('Please check the highlighted details.');
      if (firstInvalid) formRef.current?.querySelector<HTMLInputElement>(`[name="${firstInvalid.key}"]`)?.focus();
      return;
    }
    if (design.quantity < MIN_ORDER_QUANTITY) {
      setProblem(`The minimum order is ${MIN_ORDER_QUANTITY} pieces. Close this window and raise the quantity.`);
      return;
    }
    if (uploads.length > MAX_ARTWORK_FILES) {
      setProblem(`An order can include at most ${MAX_ARTWORK_FILES} uploaded artwork files. Close this window and remove some uploads.`);
      return;
    }

    setProblem(null);
    sending.current = true;
    setPhase('preparing');
    const customer = {
      school_or_company_name: details.school.trim(),
      contact_email: details.email.trim().toLowerCase(),
      phone: details.phone.trim(),
      delivery_area: details.area.trim(),
    };
    const customized = orderType === 'customized' && csv !== null;
    // Uploaded images travel as separate files, so the saved design only names them.
    let uploadIndex = 0;
    const designConfig = {
      ...design,
      pricing_version: 2,
      ...(customized && split ? {student_payments:true} : {}),
      order_type: customized ? 'customized' : 'standard',
      decorations: design.decorations.map((d) => (d.kind === 'upload' ? { ...d, value: `artwork file ${++uploadIndex}`, uploadAlternate: undefined } : d)),
    };
    const order = {
      customer,
      product: design.product,
      quantity: design.quantity,
      unit_price: unitPrice,
      total_amount: total,
      design_config: designConfig as Record<string, unknown>,
    };
    // The same order always gets the same id, so a retry can never be saved twice.
    const submissionId = await submissionIdFor(
      JSON.stringify({ account: sandboxOrder ? undefined : user?.id, order, csv: customized ? csv.text : null, artwork: uploads.map((u) => [u.name, u.dataUrl]) }),
    );

    let pdf: Blob;
    let artwork: File[];
    try {
      if (!stage.current) throw new Error('No garment preview');
      const views = await captureGarmentViews(stage.current);
      // The production sheet must show exactly Front, Left, Right and Back, or nothing is sent.
      if (views.length !== CAPTURE_VIEWS.length || views.some((view, i) => view.label !== CAPTURE_VIEWS[i].label)) throw new Error('A garment view is missing');
      pdf = await buildProductionPdf(views, sandboxOrder ? 'TEST ONLY - DO NOT MANUFACTURE' : 'UniformConnect Design Lab order', [
        `Customer: ${customer.school_or_company_name}`,
        `Contact: ${customer.contact_email} / ${customer.phone}`,
        `Delivery area: ${customer.delivery_area}`,
        `Product: ${productCode} - ${productName}`,
        `Quantity: ${design.quantity} pieces at AED ${unitPrice} each (estimate AED ${total.toLocaleString()})`,
        customized ? `Order type: customized, ${csv.rows} rows in the attached CSV` : 'Order type: standard design',
        `Uploaded artwork files: ${uploads.length}`,
        `Prepared ${new Date().toISOString().slice(0, 16).replace('T', ' ')} UTC - reference ${submissionId}`,
      ]);
      artwork = await collectArtworkFiles(uploads, originals);
    } catch (error) {
      console.error('Design Lab order files could not be prepared', error);
      setProblem('We could not prepare your production sheet. Nothing was sent — please try again.');
      setFailedOnce(true);
      sending.current = false;
      setPhase('form');
      return;
    }

    setPhase('sending');
    const result = await sendDesignOrder({ submission_id: submissionId, ...order }, { pdf, csv: customized ? csv.file : null, artwork });
    if (result.kind === 'saved') {
      if (!sandboxOrder) clearSubmissionId();
      setSaved(result);
      if (result.token) {
        try {
          setStripeUrl(await openCheckout(result.token));
        } catch {
          // Resume the same payment from the saved order. Never resubmit to get a URL.
          setSaved({ ...result, message: sandboxOrder ? 'Test order saved. Check payment status to resume checkout.' : 'Your order is saved. Open your payment page below to complete it.' });
        }
      }
      setPhase('done');
      return;
    }
    sending.current = false;
    if (result.kind === 'invalid') {
      const fromServer: CustomerErrors = {};
      for (const [key, message] of Object.entries(result.fields)) {
        if (SERVER_FIELDS[key]) fromServer[SERVER_FIELDS[key]] = message;
        if (key === 'csv') setCsvError(message);
      }
      setErrors(fromServer);
    }
    setProblem(result.message);
    setFailedOnce(true);
    setPhase('form');
  };

  return (
    <div className="modal-backdrop" onMouseDown={close}>
      <div className="order-modal checkout-modal" role="dialog" aria-modal="true" aria-labelledby="ucdl-checkout-title" onMouseDown={(e) => e.stopPropagation()}>
        <button type="button" className="modal-close" aria-label="Close" onClick={close} disabled={busy}>×</button>
        {!user && phase === 'form' ? (
          <form onSubmit={async event => {
            event.preventDefault();
            if (loginBusy || loading) return;
            const form = new FormData(event.currentTarget);
            setLoginBusy(true);
            setLoginError('');
            try {
              // The global signIn helper navigates away. Keep the editor mounted here.
              const credentials = { email: String(form.get('email')).trim(), password: String(form.get('password')) };
              if (register) {
                const { data, error } = await supabase.auth.signUp({
                  ...credentials, options: {
                    data: { full_name: String(form.get('full_name')).trim() },
                    emailRedirectTo: window.location.origin + '/account',
                  },
                });
                if (error) setLoginError(error.message);
                else if (!data.session) {
                  setConfirmation(true);
                  setRegister(false);
                }
              } else {
                const { error } = await supabase.auth.signInWithPassword(credentials);
                if (error) setLoginError('Sign-in failed. Check your email and password and try again.');
              }
            } catch {
              setLoginError('Connection interrupted. Your design is still here. Please try again.');
            } finally {
              setLoginBusy(false);
            }
          }}>
            <span className="eyebrow">DESIGN LAB</span>
            <h2 id="ucdl-checkout-title">{register ? 'Create your account' : 'Sign in to continue'}</h2>
            {confirmation && <p role="status">Check your inbox for the confirmation link. Open it in another tab, then return here to continue with your design.</p>}
            <p>{loading ? 'Checking your session…' : 'You’re not signed in. Your design will stay here while you sign in.'}</p>
            <fieldset className="checkout-fields" disabled={loading || loginBusy}>
              {register && <label>Full name<input name="full_name" maxLength={100} autoComplete="name" required /></label>}
              <label>Email<input name="email" type="email" autoComplete="username" required /></label>
              <label>Password<input name="password" key={String(register)} type="password" autoComplete={register ? 'new-password' : 'current-password'} required /></label>
            </fieldset>
            {loginError && <p className="checkout-problem" role="alert">{loginError}</p>}
            <button className="solid-btn modal-primary" disabled={loading || loginBusy}>{loginBusy ? 'PLEASE WAIT…' : register ? 'CREATE ACCOUNT' : 'SIGN IN & CONTINUE'}</button>
            <button type="button" className="uc-auth-toggle" disabled={loginBusy} onClick={() => {
              setLoginError(''); setConfirmation(false); setRegister(!register);
            }}>{register ? 'Already registered? Sign in' : 'New to UniformConnect? Sign up'}</button>
          </form>
        ) : phase === 'done' && saved ? (
          <div className="checkout-done" role="status">
            <span className="eyebrow">{sandboxOrder ? 'TEST ORDER · NO PRODUCTION' : saved.token ? 'AWAITING PAYMENT' : 'ORDER RECEIVED'}</span>
            <h2 id="ucdl-checkout-title">{saved.token ? 'Complete payment to confirm your order' : 'Thank you — your order is in'}</h2>
            <p>Your order number</p>
            <strong className="order-number">{saved.orderNumber}</strong>
            <p>{stripeUrl ? 'Your order is saved. Complete payment securely in a separate tab.' : saved.message}</p>
            {stripeUrl && <a className="solid-btn modal-primary" href={stripeUrl} target="_blank" rel="noopener noreferrer">OPEN STRIPE IN A NEW TAB ↗</a>}
            {saved.token
              ? <a target={window.self !== window.top ? "_blank" : "_self"} rel="noopener noreferrer" href={`/pay#${saved.token}`}>{sandboxOrder ? 'Check status and resume test checkout' : 'Check payment status or resume payment'}</a>
              : sandboxOrder ? <p>Review ID {saved.orderId}</p>
              : <p>Our team will confirm artwork, sizing and delivery with you before any payment is taken.</p>}
            <button type="button" className="solid-btn modal-primary" onClick={onClose}>DONE</button>
          </div>
        ) : (
          <form key="order" ref={formRef} onSubmit={submit} noValidate>
            <span className="eyebrow">{sandboxOrder ? 'TEST ONLY · NO CHARGE OR FULFILLMENT' : 'YOUR BUILD'}</span>
            <h2 id="ucdl-checkout-title">{sandboxOrder ? 'Place a test order' : 'Place your order'}</h2>
            <div className="order-summary">
              <span>{design.quantity} × {productName}</span>
              <b>AED&nbsp;&nbsp;{total.toLocaleString()}</b>
            </div>
            <fieldset className="checkout-fields" disabled={busy}>
              {FIELDS.map((field) => (
                <label key={field.key} className={errors[field.key] ? 'has-error' : ''}>
                  <span>{field.label}</span>
                  <input
                    name={field.key}
                    type={field.type}
                    autoComplete={field.autoComplete}
                    placeholder={field.placeholder}
                    value={details[field.key]}
                    onChange={(e) => setField(field.key, e.target.value)}
                    aria-invalid={errors[field.key] ? true : undefined}
                    aria-describedby={errors[field.key] ? `ucdl-error-${field.key}` : undefined}
                  />
                  {errors[field.key] && <em id={`ucdl-error-${field.key}`}>{errors[field.key]}</em>}
                </label>
              ))}
              <div className="checkout-type" role="radiogroup" aria-label="Order type">
                <label className={orderType === 'standard' ? 'active' : ''}>
                  <input type="radio" name="order-type" checked={orderType === 'standard'} onChange={() => { setOrderType('standard'); setCsvError(null); setProblem(null); }} />
                  <span><b>Standard design</b><small>Every piece is made exactly as designed. We confirm sizes with you.</small></span>
                </label>
                <label className={orderType === 'customized' ? 'active' : ''}>
                  <input type="radio" name="order-type" checked={orderType === 'customized'} onChange={() => setOrderType('customized')} />
                  <span><b>With a customization list</b><small>Attach a CSV with one row per piece: size, plus name or number if needed.</small></span>
                </label>
              </div>
              {orderType === 'customized' && (
                <div className={`checkout-csv ${csvError ? 'has-error' : ''}`}>
                  <label>
                    <span>Customization CSV (must include a Size column)</span>
                    <input type="file" accept=".csv,text/csv" onChange={chooseCsv} aria-invalid={csvError ? true : undefined} aria-describedby="ucdl-csv-status" />
                  </label>
                  <p id="ucdl-csv-status">
                    {csvError ? <em>{csvError}</em> : csv ? <b>{csv.file.name} — {csv.rows} {csv.rows === 1 ? 'row' : 'rows'} ready</b> : 'No file chosen yet.'}
                  </p>
                  <label><input type="checkbox" checked={split} onChange={e=>setSplit(e.target.checked)}/> Each student pays separately</label>
                  {split && <p>Use one unique Email and Size per garment. After approval, each student pays AED {unitPrice.toFixed(2)}. Production waits for everyone.</p>}
                  <a href={split ? 'data:text/csv;charset=utf-8,Name%2CSize%2CNumber%2CEmail%0A' : TEMPLATE_HREF} download="uniform-customization-template.csv">Download a CSV template</a>
                </div>
              )}
            </fieldset>
            <p className="checkout-note">
              We attach a production sheet with the front, left, right and back views
              {uploads.length > 0 ? ` and your ${uploads.length} uploaded artwork ${uploads.length === 1 ? 'file' : 'files'}` : ''}.
            </p>
            {problem && <p className="checkout-problem" role="alert">{problem}</p>}
            <button type="submit" className="solid-btn modal-primary" disabled={busy || (!sandboxOrder && (orderType==='standard' ? !directPay : split && !payOnline))} aria-busy={busy}>
              {busy && <i className="checkout-spinner" aria-hidden="true" />}
              {phase === 'preparing' ? 'PREPARING YOUR ORDER…' : phase === 'sending' ? (saved ? 'OPENING STRIPE…' : 'SAVING YOUR ORDER…') : failedOnce ? 'TRY AGAIN' : sandboxOrder ? (orderType === 'standard' && total * 100 <= 99999999 ? 'CONTINUE TO STRIPE TEST' : 'REQUEST TEST REVIEW') : !payOnline && (split || orderType==='standard') ? 'ONLINE PAYMENT UNAVAILABLE' : directPay ? 'CONTINUE TO SECURE PAYMENT' : 'PLACE ORDER'}
            </button>
            <small>{sandboxOrder ? 'Standard orders open Stripe test checkout. Customization lists and large totals require review. Use test data only.' : !payOnline && (split || orderType==='standard') ? 'Please contact UniformConnect for help with this order.' : directPay ? 'You will pay securely by card on Stripe. Trying again never creates a second order.' : 'No payment is collected now. Trying again never creates a second order.'}</small>
          </form>
        )}
      </div>
      {/* Hidden copy of the four garment views, read when the production PDF is built. */}
      <div className="ucdl-capture" ref={stage} aria-hidden="true" {...{ inert: '' }}>
        {CAPTURE_VIEWS.map((view) => (
          <div key={view.id} className="ucdl-capture-cell" data-capture-view={view.id} data-capture-label={view.label}>
            {renderView(view.id)}
          </div>
        ))}
      </div>
    </div>
  );
}

