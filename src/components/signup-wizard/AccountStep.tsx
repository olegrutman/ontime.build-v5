import { useState, useMemo, useEffect } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Card } from '@/components/ui/card';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Mail, Lock, User, Phone, Loader2, ArrowLeft, Users } from 'lucide-react';
import { z } from 'zod';
import { getJobTitlesForOrgType } from '@/types/organization';
import type { SignupWizardData } from './types';
import { formatPhone } from '@/lib/formatPhone';
import { cn } from '@/lib/utils';
import { Link } from '@/lib/router-compat';
import { supabase } from '@/integrations/supabase/client';

function getPasswordStrength(password: string): { score: number; label: string; color: string } {
  if (!password) return { score: 0, label: '', color: '' };
  let score = 0;
  if (password.length >= 6) score++;
  if (password.length >= 10) score++;
  if (/[A-Z]/.test(password)) score++;
  if (/[0-9]/.test(password)) score++;
  if (/[^A-Za-z0-9]/.test(password)) score++;

  if (score <= 2) return { score, label: 'Weak', color: 'bg-destructive' };
  if (score <= 3) return { score, label: 'Fair', color: 'bg-state-open' };
  if (score <= 4) return { score, label: 'Good', color: 'bg-type-sov' };
  return { score, label: 'Strong', color: 'bg-state-approved' };
}

const schema = z.object({
  firstName: z.string().min(1, 'First name is required'),
  lastName: z.string().min(1, 'Last name is required'),
  email: z.string().email('Please enter a valid email'),
  password: z.string().min(6, 'Password must be at least 6 characters'),
  confirmPassword: z.string().min(1, 'Please confirm your password'),
}).refine(d => d.password === d.confirmPassword, {
  message: 'Passwords do not match',
  path: ['confirmPassword'],
});

interface Props {
  data: SignupWizardData;
  onChange: (fields: Partial<SignupWizardData>) => void;
  onNext: () => void;
  onBack?: (() => void) | undefined;
  loading: boolean;
  showJobTitle?: boolean | undefined;
  alreadyRegisteredError?: boolean | undefined;
  onRequestJoin?: ((org: { org_id: string; org_name: string; allow_join_requests: boolean }) => void) | undefined;
}

export function AccountStep({ data, onChange, onNext, onBack, loading, showJobTitle, alreadyRegisteredError, onRequestJoin }: Props) {
  const [errors, setErrors] = useState<Record<string, string>>({});
  const strength = useMemo(() => getPasswordStrength(data.password), [data.password]);
  const [domainSuggestions, setDomainSuggestions] = useState<Array<{ org_id: string; org_name: string; org_type: string; member_count: number; allow_join_requests: boolean }>>([]);

  // Look up existing orgs matching the user's email domain
  useEffect(() => {
    const email = data.email.trim();
    if (!/\S+@\S+\.\S+/.test(email)) { setDomainSuggestions([]); return; }
    const handle = setTimeout(async () => {
      const { data: rows } = await supabase.rpc('suggest_orgs_by_email_domain', { _email: email });
      setDomainSuggestions((rows as any) || []);
    }, 400);
    return () => clearTimeout(handle);
  }, [data.email]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setErrors({});

    const result = schema.safeParse(data);
    if (!result.success) {
      const fieldErrors: Record<string, string> = {};
      result.error.errors.forEach(err => {
        if (err.path[0]) fieldErrors[err.path[0] as string] = err.message;
      });
      setErrors(fieldErrors);
      return;
    }
    onNext();
  };

  return (
    <Card className="p-6 md:p-8">
      <div className="mb-6">
        <h2 className="text-xl font-semibold">Create your account</h2>
        <p className="text-sm text-muted-foreground mt-1">Let's start with your personal information</p>
      </div>

      {alreadyRegisteredError && (
        <div className="mb-4 rounded-lg border border-destructive/30 bg-destructive/5 p-4">
          <p className="text-sm font-medium text-destructive">An account with this email already exists.</p>
          <p className="text-sm text-muted-foreground mt-1">
            Try{' '}
            <Link to="/auth" className="text-primary hover:underline font-medium">signing in</Link>{' '}
            instead, or use a different email address.
          </p>
        </div>
      )}

      <form onSubmit={handleSubmit} className="space-y-4">
        <div className="grid grid-cols-2 gap-3">
          <div>
            <Label htmlFor="firstName">First Name *</Label>
            <div className="relative mt-1">
              <User className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
              <Input
                id="firstName"
                value={data.firstName}
                onChange={e => onChange({ firstName: e.target.value })}
                placeholder="John"
                className="pl-10"
              />
            </div>
            {errors["firstName"] && <p className="text-xs text-destructive mt-1">{errors["firstName"]}</p>}
          </div>
          <div>
            <Label htmlFor="lastName">Last Name *</Label>
            <Input
              id="lastName"
              value={data.lastName}
              onChange={e => onChange({ lastName: e.target.value })}
              placeholder="Smith"
              className="mt-1"
            />
            {errors["lastName"] && <p className="text-xs text-destructive mt-1">{errors["lastName"]}</p>}
          </div>
        </div>

        <div>
          <Label htmlFor="email">Email *</Label>
          <div className="relative mt-1">
            <Mail className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
            <Input
              id="email"
              type="email"
              value={data.email}
              onChange={e => onChange({ email: e.target.value })}
              placeholder="you@company.com"
              className="pl-10"
            />
          </div>
          {errors["email"] && <p className="text-xs text-destructive mt-1">{errors["email"]}</p>}

          {/* Domain-based suggestion — offer to join teammates' org */}
          {domainSuggestions.length > 0 && !data.joinOrgId && (
            <div className="mt-3 rounded-lg border border-primary/30 bg-primary/5 p-3">
              <div className="flex items-center gap-2 mb-2">
                <Users className="w-4 h-4 text-primary" />
                <p className="text-xs font-semibold text-foreground">
                  Teammates from your email domain are already on Ontime.Build
                </p>
              </div>
              <div className="space-y-1.5">
                {domainSuggestions.map(s => (
                  <div key={s.org_id} className="flex items-center justify-between gap-2 text-sm">
                    <div className="min-w-0 flex-1">
                      <div className="font-medium truncate">{s.org_name}</div>
                      <div className="text-xs text-muted-foreground">
                        {s.org_type} · {s.member_count} member{s.member_count === 1 ? '' : 's'}
                      </div>
                    </div>
                    {s.allow_join_requests ? (
                      <button
                        type="button"
                        onClick={() => {
                          onChange({ joinOrgId: s.org_id, joinOrgName: s.org_name, signupPath: 'join' });
                          onRequestJoin?.(s);
                        }}
                        className="text-xs font-semibold text-primary hover:underline whitespace-nowrap"
                      >
                        Request to join →
                      </button>
                    ) : (
                      <span className="text-xs text-muted-foreground whitespace-nowrap">Invite only</span>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        <div>
          <Label htmlFor="phone">Phone Number</Label>
          <div className="relative mt-1">
            <Phone className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
            <Input
              id="phone"
              type="tel"
              value={data.phone}
              onChange={e => onChange({ phone: formatPhone(e.target.value) })}
              placeholder="(303)669-1130"
              className="pl-10"
            />
          </div>
        </div>

        {showJobTitle && (
          <div>
            <Label htmlFor="jobTitle">Job Title</Label>
            <Select value={data.jobTitle} onValueChange={v => onChange({ jobTitle: v })}>
              <SelectTrigger id="jobTitle" className="mt-1">
                <SelectValue placeholder="Select your job title" />
              </SelectTrigger>
              <SelectContent>
                {getJobTitlesForOrgType(data.orgType).map(t => (
                  <SelectItem key={t} value={t}>{t}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        )}

        <div className="grid grid-cols-2 gap-3">
          <div>
            <Label htmlFor="password">Password *</Label>
            <div className="relative mt-1">
              <Lock className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
              <Input
                id="password"
                type="password"
                value={data.password}
                onChange={e => onChange({ password: e.target.value })}
                placeholder="••••••••"
                className="pl-10"
              />
            </div>
            {errors["password"] && <p className="text-xs text-destructive mt-1">{errors["password"]}</p>}
          </div>
          <div>
            <Label htmlFor="confirmPassword">Confirm *</Label>
            <div className="relative mt-1">
              <Lock className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
              <Input
                id="confirmPassword"
                type="password"
                value={data.confirmPassword}
                onChange={e => onChange({ confirmPassword: e.target.value })}
                placeholder="••••••••"
                className="pl-10"
              />
            </div>
            {errors["confirmPassword"] && <p className="text-xs text-destructive mt-1">{errors["confirmPassword"]}</p>}
          </div>
        </div>

        {/* Password strength indicator */}
        {data.password && (
          <div className="space-y-1">
            <div className="flex gap-1">
              {[1, 2, 3, 4, 5].map(i => (
                <div
                  key={i}
                  className={cn(
                    'h-1.5 flex-1 rounded-full transition-colors',
                    i <= strength.score ? strength.color : 'bg-muted',
                  )}
                />
              ))}
            </div>
            <p className={cn(
              'text-xs',
              strength.score <= 2 ? 'text-destructive' : 'text-muted-foreground',
            )}>
              Password strength: {strength.label}
            </p>
          </div>
        )}

        {/* Terms acknowledgment */}
        <p className="text-xs text-muted-foreground text-center">
          By creating an account, you agree to our{' '}
          <span className="text-primary hover:underline cursor-pointer font-medium">Terms of Service</span>{' '}
          and{' '}
          <span className="text-primary hover:underline cursor-pointer font-medium">Privacy Policy</span>.
        </p>

        <div className={cn('flex gap-3', onBack ? '' : '')}>
          {onBack && (
            <Button type="button" variant="outline" onClick={onBack} className="gap-2">
              <ArrowLeft className="w-4 h-4" />
              Back
            </Button>
          )}
          <Button type="submit" className={cn('h-11', onBack ? 'flex-1' : 'w-full')} disabled={loading}>
            {loading ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : null}
            Continue
          </Button>
        </div>
      </form>
    </Card>
  );
}
