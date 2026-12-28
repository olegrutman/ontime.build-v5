import { useState, useCallback, useRef, useEffect } from 'react';
import { useNavigate } from '@/lib/router-compat';

import { PasswordStrength } from './PasswordStrength';
import { StepIndicator } from './StepIndicator';
import { OTPInput } from './OTPInput';
import { RoleSelector } from './RoleSelector';
import { GoogleIcon } from './GoogleIcon';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/hooks/useAuth';
import { authCallbackUrl } from '@/lib/authRedirects';
import type { Database } from '@/integrations/supabase/types';

type OrgType = Database['public']['Enums']['org_type'];
const ROLE_TO_ORG_TYPE: Record<string, OrgType> = {
  gc: 'GC',
  tc: 'TC',
  crew: 'FC',
  supplier: 'SUPPLIER',
};

const VERIFICATION_CODE_LENGTH = 6;
const PENDING_KEY = 'ontime_pending_signup';

interface JoinOrg {
  org_id: string;
  org_name: string;
  org_type: string;
  org_trade: string | null;
  org_address: { city?: string | undefined; state?: string | undefined } | null;
  admin_name: string | null;
  allow_join_requests: boolean;
}

/* ── Mock data (kept for future API) ── */
// const MOCK_ORGS = [
//   { id: 'kc', name: 'Kowalski Construction', abbr: 'KC', members: 8, plan: 'GC account', admins: [{ av: 'DK', name: 'Derek K.' }], domain: 'kowalski.com' },
//   { id: 'apex', name: 'Apex Build Group', abbr: 'AB', members: 14, plan: 'GC account', admins: [{ av: 'SP', name: 'Sarah P.' }], domain: 'apexbuild.com' },
//   { id: 'mesa', name: 'Mesa Logistics Hub', abbr: 'ML', members: 5, plan: 'Trade Co.', admins: [{ av: 'JT', name: 'J. Torres' }], domain: 'mesalogistics.com' },
// ];
// const INVITE_CODES = { APEX01: 'apex', KC2024: 'kc', MESA55: 'mesa' };

interface SignUpScreenProps {
  onSignUp: (email: string, password: string, fullName: string) => Promise<{ error: Error | null; emailSent?: boolean | undefined; message?: string | undefined }>;
  onGoogleSignIn: () => Promise<void>;
  onGoToSignIn: () => void;
  onSuccess: (data: { name: string; email: string; role: string; company: string }) => void;
}

export function SignUpScreen({ onSignUp, onGoogleSignIn, onGoToSignIn, onSuccess }: SignUpScreenProps) {
  const navigate = useNavigate();
  const { user, userOrgRoles, refreshUserData, loading: authLoading } = useAuth();
  const [step, setStep] = useState(1);
  // Phone signup path disabled until fully wired; email only.
  const [method, setMethod] = useState<'email' | 'phone'>('email');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [showPw, setShowPw] = useState(false);
  const [terms, setTerms] = useState(false);
  const [loading, setLoading] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});

  // Step 2 - OTP
  const [otpValue, setOtpValue] = useState('');
  const [otpError, setOtpError] = useState(false);
  const [otpErrorMsg, setOtpErrorMsg] = useState<string>('Incorrect code. Please try again or request a new one.');
  const [resendSeconds, setResendSeconds] = useState(30);
  const [resendNotice, setResendNotice] = useState<{ type: 'success' | 'error'; message: string } | null>(null);
  const [showCodeEntry, setShowCodeEntry] = useState(false);
  const timerRef = useRef<ReturnType<typeof setInterval> | undefined>(undefined);


  // Step 3 - Company: choose new org vs join existing
  const [orgMode, setOrgMode] = useState<'new' | 'join' | null>(null);
  const [selectedRole, setSelectedRole] = useState('gc');
  const [company, setCompany] = useState('');
  const [joinQuery, setJoinQuery] = useState('');
  const [joinResults, setJoinResults] = useState<JoinOrg[]>([]);
  const [joinSearching, setJoinSearching] = useState(false);
  const [joinSearched, setJoinSearched] = useState(false);
  const [joinSearchFailed, setJoinSearchFailed] = useState(false);
  const [pendingOrgName, setPendingOrgName] = useState<string | null>(null);

  const formatPhoneInput = (val: string) => {
    let v = val.replace(/\D/g, '');
    if (v.length > 10) v = v.slice(0, 10);
    if (v.length > 6) return `(${v.slice(0, 3)}) ${v.slice(3, 6)}-${v.slice(6)}`;
    if (v.length > 3) return `(${v.slice(0, 3)}) ${v.slice(3)}`;
    if (v.length) return `(${v}`;
    return '';
  };

  const startResendTimer = useCallback(() => {
    setResendSeconds(30);
    if (timerRef.current) clearInterval(timerRef.current);
    timerRef.current = setInterval(() => {
      setResendSeconds(prev => {
        if (prev <= 1) {
          clearInterval(timerRef.current);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
  }, []);

  useEffect(() => {
    return () => { if (timerRef.current) clearInterval(timerRef.current); };
  }, []);

  // Restore pending signup data (e.g., user verified via email link in a new tab)
  useEffect(() => {
    if (authLoading) return;
    const saved = localStorage.getItem(PENDING_KEY);
    if (saved) {
      try {
        const data = JSON.parse(saved) as { name?: string | undefined; email?: string | undefined; step?: number | undefined };
        if (data.name && !name) setName(data.name);
        if (data.email && !email) setEmail(data.email);
      } catch { /* ignore */ }
    }
    // If user is authenticated already but has no org, skip ahead to role/company step
    if (user && userOrgRoles.length === 0 && step < 3) {
      setStep(3);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [authLoading, user, userOrgRoles.length]);

  // Existing pending join request → show waiting state instead of company step
  useEffect(() => {
    if (!user || userOrgRoles.length > 0) return;
    let active = true;
    (async () => {
      const { data } = await supabase
        .from('org_join_requests')
        .select('id, organization:organizations(name)')
        .eq('user_id', user.id)
        .eq('status', 'pending')
        .limit(1);
      if (active && data && data.length > 0) {
        setPendingOrgName((data[0]!.organization as { name?: string | undefined } | null)?.name || 'the organization');
      }
    })();
    return () => { active = false; };
  }, [user, userOrgRoles.length]);

  // While waiting on email verification, detect it automatically (link clicked
  // here or in another tab) and move the wizard forward.
  useEffect(() => {
    if (step !== 2) return;
    const { data: { subscription } } = supabase.auth.onAuthStateChange((_e, session) => {
      if (session?.user?.email_confirmed_at) {
        refreshUserData();
        setStep(3);
      }
    });
    const poll = setInterval(async () => {
      const { data: { session } } = await supabase.auth.getSession();
      if (session?.user?.email_confirmed_at) {
        clearInterval(poll);
        await refreshUserData();
        setStep(3);
      }
    }, 4000);
    return () => { subscription.unsubscribe(); clearInterval(poll); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [step]);

  const goToStep = (n: number) => {
    setStep(n);
    if (n === 2) {
      setOtpValue('');
      setOtpError(false);
      startResendTimer();
    }
  };

  /* ── Step 1: Validate + create account ── */
  const handleStep1 = async () => {
    setFieldErrors({});
    if (!name.trim()) { setFieldErrors({ name: 'Name is required' }); return; }
    if (method === 'email') {
      if (!/\S+@\S+\.\S+/.test(email)) { setFieldErrors({ email: 'Valid email required' }); return; }
    } else {
      if (phone.replace(/\D/g, '').length < 10) { setFieldErrors({ phone: 'Valid number required' }); return; }
    }
    if (password.length < 8) { setFieldErrors({ password: 'Min 8 characters' }); return; }
    if (!terms) { setFieldErrors({ terms: 'Required' }); return; }

    setLoading(true);
    // Phone path disabled; always use the real email address.
    const { error, emailSent, message } = await onSignUp(email, password, name);
    setLoading(false);

    if (error) {
      if (error.message?.toLowerCase().includes('already registered') || error.message?.toLowerCase().includes('already been registered')) {
        setFieldErrors({ email: 'An account with this email already exists. Try signing in.' });
      } else {
        setFieldErrors({ form: error.message });
      }
      return;
    }

    if (emailSent === false) {
      setFieldErrors({ email: message || 'We could not send a new verification code for this email. Try signing in or use Resend verification.' });
      return;
    }

    // Persist so a callback from the email link can resume the wizard
    try {
      localStorage.setItem(PENDING_KEY, JSON.stringify({ name, email, step: 2 }));
    } catch { /* ignore */ }

    // Move to step 2 (OTP / verify email screen)
    goToStep(2);
  };

  /* ── Step 2: OTP verify against Supabase ── */
  const handleVerifyOTP = async () => {
    if (otpValue.length < VERIFICATION_CODE_LENGTH) {
      setOtpErrorMsg(`Please enter all ${VERIFICATION_CODE_LENGTH} digits.`);
      setOtpError(true);
      return;
    }
    if (method !== 'email') {
      // Phone path not wired yet
      setOtpErrorMsg('Phone verification is not available yet.');
      setOtpError(true);
      return;
    }
    setLoading(true);
    const { error } = await supabase.auth.verifyOtp({
      email,
      token: otpValue,
      type: 'email',
    });
    setLoading(false);
    if (error) {
      setOtpErrorMsg(error.message || 'Incorrect code. Please try again or request a new one.');
      setOtpError(true);
      return;
    }
    setOtpError(false);
    await refreshUserData();
    goToStep(3);
  };

  const handleResend = async () => {
    setOtpValue('');
    setOtpError(false);
    setResendNotice(null);

    // If the user has already confirmed via the email link, resend is a silent
    // no-op on Supabase's side. Detect that and move them forward instead.
    const { data: { session } } = await supabase.auth.getSession();
    if (session?.user?.email_confirmed_at || session?.user?.confirmed_at) {
      setResendNotice({ type: 'success', message: 'Your email is already verified — continuing…' });
      await refreshUserData();
      goToStep(3);
      return;
    }

    startResendTimer();
    if (method === 'email' && email) {
      const { error } = await supabase.auth.resend({
        type: 'signup',
        email,
        options: { emailRedirectTo: authCallbackUrl() },
      });
      if (error) {
        const msg = error.message?.toLowerCase() || '';
        if (msg.includes('rate') || msg.includes('too many') || msg.includes('security purposes')) {
          setResendNotice({ type: 'error', message: 'Too many requests. Please wait a moment and try again.' });
        } else if (msg.includes('already') && msg.includes('confirm')) {
          setResendNotice({ type: 'success', message: 'Your email is already verified — continuing…' });
          await refreshUserData();
          goToStep(3);
        } else {
          setResendNotice({ type: 'error', message: error.message || 'Could not send the code. Please try again.' });
        }
        return;
      }
      setResendNotice({ type: 'success', message: `New code sent to ${email}. Check your inbox.` });
    }
  };


  /* ── Step 3: Finish — create organization ── */
  const handleFinish = async () => {
    setFieldErrors({});
    if (!company.trim()) {
      setFieldErrors({ company: 'Company name is required' });
      return;
    }
    const orgType = ROLE_TO_ORG_TYPE[selectedRole];
    if (!orgType) {
      setFieldErrors({ form: 'Please choose a role' });
      return;
    }

    setLoading(true);

    // Ensure we have a session — if user landed here via email link in a fresh tab,
    // useAuth should already reflect the session. Double-check.
    const { data: { session } } = await supabase.auth.getSession();
    if (!session) {
      setLoading(false);
      setFieldErrors({ form: 'Your session expired. Please sign in again.' });
      return;
    }

    const nameParts = (name || '').trim().split(/\s+/);
    const firstName = nameParts[0] || '';
    const lastName = nameParts.slice(1).join(' ') || '';

    const { error: orgError } = await supabase.rpc('create_organization_and_set_admin', {
      _org_type: orgType,
      _org_name: company.trim(),
      _address: {},
      _org_phone: null as unknown as string,
      _user_first_name: firstName,
      _user_last_name: lastName,
    });

    if (orgError) {
      setLoading(false);
      setFieldErrors({ form: orgError.message || 'Failed to create organization' });
      return;
    }

    localStorage.removeItem(PENDING_KEY);
    await refreshUserData();
    setLoading(false);

    const contact = method === 'email' ? email : phone;
    onSuccess({ name, email: contact, role: selectedRole, company });
    // Navigate to dashboard once org exists
    navigate('/dashboard', { replace: true });
  };

  /* ── Step 3 (join path): search orgs + request to join ── */
  const handleJoinSearch = async () => {
    setJoinSearching(true);
    setJoinSearched(true);
    const { data, error } = await supabase.rpc('search_organizations_for_join', {
      _state: null,
      _trade: null,
      _query: (joinQuery || null)!,
      _limit: 25,
    });
    setJoinResults(!error && data ? (data as unknown as JoinOrg[]) : []);
    setJoinSearchFailed(!!error);
    setJoinSearching(false);
  };

  const handleRequestJoin = async (org: JoinOrg) => {
    setFieldErrors({});
    if (!org.allow_join_requests) {
      setFieldErrors({ form: `${org.org_name} requires an invitation. Ask their admin to invite you.` });
      return;
    }
    const { data: { session } } = await supabase.auth.getSession();
    if (!session) {
      setFieldErrors({ form: 'Your session expired. Please sign in again.' });
      return;
    }
    setLoading(true);
    const nameParts = (name || '').trim().split(/\s+/);
    await supabase.from('profiles').update({
      first_name: nameParts[0] || '',
      last_name: nameParts.slice(1).join(' ') || '',
      full_name: (name || '').trim(),
    }).eq('user_id', session.user.id);

    const { error } = await supabase.from('org_join_requests').insert({
      organization_id: org.org_id,
      user_id: session.user.id,
    });
    setLoading(false);
    if (error) {
      setFieldErrors({ form: error.message });
      return;
    }
    localStorage.removeItem(PENDING_KEY);
    setPendingOrgName(org.org_name);
  };

  const contact = method === 'email' ? email : phone;


  /* ── Pending join approval ── */
  if (pendingOrgName) {
    return (
      <div className="auth-screen-enter">
        <div className="auth-card">
          <div className="auth-header">
            <div className="auth-screen-icon">⏳</div>
            <div className="auth-title">Request sent</div>
            <div className="auth-sub">
              We asked an admin at <strong>{pendingOrgName}</strong> to add you to their team.
              You'll get an email as soon as they approve it.
            </div>
          </div>
          <button className="auth-cta-btn" onClick={() => navigate('/dashboard', { replace: true })}>
            <span>Check status</span>
          </button>
        </div>
        <div className="auth-switch-link">
          Wrong company? <button onClick={() => { setPendingOrgName(null); setOrgMode('join'); }}>Search again</button>
        </div>
      </div>
    );
  }

  return (
    <div className="auth-screen-enter">
      <div className="auth-card">
        <div className="auth-header">
          <div className="auth-screen-icon">🚀</div>
          <div className="auth-title">Create your account</div>
          <div className="auth-sub">Get started with Ontime.Build in 60 seconds</div>
        </div>

        {/* Step indicator */}
        <StepIndicator currentStep={step} labels={['Account', 'Verify', 'Company']} />


        {/* ── STEP 1 ── */}
        {step === 1 && (
          <div>
            {/* Google social */}
            <div className="auth-social-btns" style={{ marginBottom: 16 }}>
              <button className="auth-social-btn" onClick={onGoogleSignIn}>
                <GoogleIcon className="auth-social-icon" />
                Continue with Google
              </button>
            </div>
            <div className="auth-divider-line">or sign up with</div>




            {/* Form error */}
            {fieldErrors["form"] && (
              <div className="auth-alert err" style={{ marginBottom: 16 }}>
                <span style={{ fontSize: '1rem', flexShrink: 0 }}>⚠</span>
                <span>{fieldErrors["form"]}</span>
              </div>
            )}

            {/* Full name */}
            <div className="auth-field">
              <div className="auth-field-label">Full name</div>
              <div className="auth-field-wrap">
                <input
                  type="text"
                  className={`auth-input-field${fieldErrors["name"] ? ' error' : ''}`}
                  placeholder="Derek Kowalski"
                  value={name}
                  onChange={e => { setName(e.target.value); setFieldErrors({}); }}
                  autoComplete="name"
                />
              </div>
              {fieldErrors["name"] && <div className="auth-field-error">{fieldErrors["name"]}</div>}
            </div>

            {/* Email fields */}
            {method === 'email' && (
              <div className="auth-field">
                <div className="auth-field-label">Work email</div>
                <div className="auth-field-wrap">
                  <input
                    type="email"
                    className={`auth-input-field${fieldErrors["email"] ? ' error' : ''}`}
                    placeholder="you@company.com"
                    value={email}
                    onChange={e => { setEmail(e.target.value); setFieldErrors({}); }}
                    autoComplete="email"
                  />
                </div>
                {fieldErrors["email"] && <div className="auth-field-error">{fieldErrors["email"]}</div>}
              </div>
            )}

            {/* Phone fields */}
            {method === 'phone' && (
              <div className="auth-field">
                <div className="auth-field-label">
                  Mobile number <span className="auth-field-hint">We'll send a verification code</span>
                </div>
                <div className="auth-field-wrap" style={{ position: 'relative' }}>
                  <div className="auth-phone-prefix">🇺🇸 +1</div>
                  <input
                    type="tel"
                    className={`auth-input-field phone-pad${fieldErrors["phone"] ? ' error' : ''}`}
                    placeholder="(555) 000-0000"
                    value={phone}
                    onChange={e => { setPhone(formatPhoneInput(e.target.value)); setFieldErrors({}); }}
                    autoComplete="tel"
                  />
                </div>
                {fieldErrors["phone"] && <div className="auth-field-error">{fieldErrors["phone"]}</div>}
              </div>
            )}

            {/* Password */}
            <div className="auth-field">
              <div className="auth-field-label">
                Password <span className="auth-field-hint">Min. 8 characters</span>
              </div>
              <div className="auth-field-wrap">
                <input
                  type={showPw ? 'text' : 'password'}
                  className={`auth-input-field${fieldErrors["password"] ? ' error' : ''}`}
                  placeholder="Create a strong password"
                  value={password}
                  onChange={e => { setPassword(e.target.value); setFieldErrors({}); }}
                  autoComplete="new-password"
                />
                <button className="auth-field-suffix-btn" type="button" onClick={() => setShowPw(!showPw)}>
                  {showPw ? 'Hide' : 'Show'}
                </button>
              </div>
              <PasswordStrength password={password} />
              {fieldErrors["password"] && <div className="auth-field-error">{fieldErrors["password"]}</div>}
            </div>

            {/* Terms */}
            <label className="auth-cb-wrap">
              <input
                type="checkbox"
                checked={terms}
                onChange={e => { setTerms(e.target.checked); setFieldErrors({}); }}
                style={fieldErrors["terms"] ? { outline: '2px solid var(--auth-red)' } : {}}
              />
              <span className="auth-cb-label">
                I agree to the <a>Terms of Service</a> and <a>Privacy Policy</a>
              </span>
            </label>

            <button className="auth-cta-btn" onClick={handleStep1} disabled={loading}>
              {loading ? <div className="auth-spinner" /> : <span>Continue →</span>}
            </button>
          </div>
        )}

        {/* ── STEP 2: Verify email (link-first) ── */}
        {step === 2 && (
          <div>
            <div className="auth-otp-badge">
              📧 Sent to {contact}
            </div>
            <div className="auth-sub" style={{ marginBottom: 14 }}>
              Open the email from Ontime.Build and click <strong>Confirm your email</strong>.
              This page continues automatically once you do — you can leave it open.
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 16 }}>
              <div className="auth-spinner" style={{ borderTopColor: 'var(--auth-amber)' }} />
              <span className="auth-sub" style={{ margin: 0 }}>Waiting for verification…</span>
            </div>

            <div className="auth-resend-row" style={{ marginBottom: 16 }}>
              Didn't get it?{' '}
              <button
                className="auth-resend-btn"
                onClick={handleResend}
                disabled={resendSeconds > 0}
              >
                {resendSeconds > 0 ? (
                  <>Resend in <span className="auth-resend-timer">0:{resendSeconds < 10 ? `0${resendSeconds}` : resendSeconds}</span></>
                ) : (
                  'Resend email'
                )}
              </button>
            </div>

            {resendNotice && (
              <div
                className={`auth-alert ${resendNotice.type === 'success' ? 'info' : 'err'}`}
                style={{ marginBottom: 12 }}
              >
                <span style={{ fontSize: '1rem', flexShrink: 0 }}>
                  {resendNotice.type === 'success' ? '✉' : '⚠'}
                </span>
                <span>{resendNotice.message}</span>
              </div>
            )}

            {!showCodeEntry ? (
              <div className="auth-resend-row">
                Email includes a code?{' '}
                <button className="auth-resend-btn" onClick={() => setShowCodeEntry(true)}>
                  Enter it manually
                </button>
              </div>
            ) : (
              <div>
                <OTPInput
                  length={VERIFICATION_CODE_LENGTH}
                  value={otpValue}
                  onChange={setOtpValue}
                  error={otpError}
                />
                <button className="auth-cta-btn" onClick={handleVerifyOTP} disabled={loading}>
                  {loading ? <div className="auth-spinner" /> : <span>Verify & Continue</span>}
                </button>
                {otpError && (
                  <div className="auth-alert err" style={{ marginTop: 12, marginBottom: 0 }}>
                    <span style={{ fontSize: '1rem', flexShrink: 0 }}>⚠</span>
                    <span>{otpErrorMsg}</span>
                  </div>
                )}
              </div>
            )}
          </div>
        )}

        {/* ── STEP 3: New company or join a team ── */}
        {step === 3 && (
          <div>
            {fieldErrors["form"] && (
              <div className="auth-alert err" style={{ marginBottom: 16 }}>
                <span style={{ fontSize: '1rem', flexShrink: 0 }}>⚠</span>
                <span>{fieldErrors["form"]}</span>
              </div>
            )}

            {/* 3a — the choice */}
            {orgMode === null && (
              <div>
                <div className="auth-sub" style={{ marginBottom: 18 }}>
                  Is your company already on Ontime.Build?
                </div>
                <div className="auth-role-grid">
                  <div className="auth-role-card" onClick={() => setOrgMode('new')}>
                    <div className="auth-role-icon">🏢</div>
                    <div className="auth-role-name">I'm new here</div>
                    <div className="auth-role-desc">Register my company</div>
                  </div>
                  <div className="auth-role-card" onClick={() => setOrgMode('join')}>
                    <div className="auth-role-icon">👥</div>
                    <div className="auth-role-name">Joining a team</div>
                    <div className="auth-role-desc">Request to join my company</div>
                  </div>
                </div>
              </div>
            )}

            {/* 3b — create new org */}
            {orgMode === 'new' && (
              <div>
                <div className="auth-sub" style={{ marginBottom: 18 }}>
                  This helps us set up the right features for you.
                </div>

                <RoleSelector selectedRole={selectedRole} onSelect={setSelectedRole} />

                <div className="auth-field">
                  <div className="auth-field-label">Company name</div>
                  <div className="auth-field-wrap">
                    <input
                      type="text"
                      className={`auth-input-field${fieldErrors["company"] ? ' error' : ''}`}
                      placeholder="e.g. Kowalski Construction"
                      value={company}
                      onChange={e => { setCompany(e.target.value); setFieldErrors({}); }}
                    />
                  </div>
                  {fieldErrors["company"] && <div className="auth-field-error">{fieldErrors["company"]}</div>}
                </div>

                <button className="auth-cta-btn amber" onClick={handleFinish} disabled={loading}>
                  {loading ? <div className="auth-spinner" /> : <span>🚀 Launch My Dashboard</span>}
                </button>
                <div className="auth-resend-row" style={{ marginTop: 12 }}>
                  <button className="auth-resend-btn" onClick={() => setOrgMode(null)}>← Back</button>
                </div>
              </div>
            )}

            {/* 3c — join existing org */}
            {orgMode === 'join' && (
              <div>
                <div className="auth-sub" style={{ marginBottom: 14 }}>
                  Search for your company and send a join request to their admin.
                </div>

                <div className="auth-field">
                  <div className="auth-field-label">Company name</div>
                  <div className="auth-field-wrap">
                    <input
                      type="text"
                      className="auth-input-field"
                      placeholder="Search by company name…"
                      value={joinQuery}
                      onChange={e => setJoinQuery(e.target.value)}
                      onKeyDown={e => e.key === 'Enter' && handleJoinSearch()}
                    />
                    <button className="auth-field-suffix-btn" type="button" onClick={handleJoinSearch}>
                      {joinSearching ? '…' : 'Search'}
                    </button>
                  </div>
                </div>

                {joinSearched && !joinSearching && joinSearchFailed && (
                  <div className="auth-alert err" role="alert" style={{ marginBottom: 12 }}>
                    <span style={{ fontSize: '1rem', flexShrink: 0 }}>⚠</span>
                    <span>The company search could not be completed. Check your connection and try again.</span>
                  </div>
                )}
                {joinSearched && !joinSearchFailed && !joinSearching && joinResults.length === 0 && (
                  <div className="auth-alert info" style={{ marginBottom: 12 }}>
                    <span style={{ fontSize: '1rem', flexShrink: 0 }}>ℹ</span>
                    <span>No companies matched. Check the spelling, or register your company instead.</span>
                  </div>
                )}

                {joinResults.map(org => (
                  <button
                    key={org.org_id}
                    className="auth-role-card"
                    style={{ width: '100%', textAlign: 'left', marginBottom: 8, display: 'block' }}
                    onClick={() => handleRequestJoin(org)}
                    disabled={loading}
                  >
                    <div className="auth-role-name">{org.org_name}</div>
                    <div className="auth-role-desc">
                      {[org.org_type, org.org_address?.city, org.org_address?.state].filter(Boolean).join(' · ')}
                      {org.allow_join_requests ? '' : ' · invitation only'}
                    </div>
                  </button>
                ))}

                <div className="auth-resend-row" style={{ marginTop: 12 }}>
                  <button className="auth-resend-btn" onClick={() => setOrgMode(null)}>← Back</button>
                </div>
              </div>
            )}
          </div>
        )}

      </div>

      <div className="auth-switch-link">
        Already have an account? <button onClick={onGoToSignIn}>Sign in</button>
      </div>
    </div>
  );
}
