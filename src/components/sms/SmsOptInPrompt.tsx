import { useEffect, useState } from 'react';
import { useLocation } from '@/lib/router-compat';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { CheckCircle2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/hooks/useAuth';
import { useDemo } from '@/contexts/DemoContext';
import { useSashaGuide } from '@/hooks/useSashaGuide';
import { formatPhone } from '@/lib/formatPhone';
import {
  SMS_PROMPT_SOURCE_PAGE,
  isSmsPromptRoute,
  normalizeConsentPhone,
  shouldShowSmsPrompt,
  type SmsPromptState,
} from '@/lib/smsConsent';
import { SmsConsentForm } from './SmsConsentForm';

/**
 * Asks a signed-in person without a recorded text consent to sign up, right after they land in
 * the app. Nothing is recorded unless they check the box and agree.
 */
export function SmsOptInPrompt() {
  const { user, profile, loading, refreshUserData } = useAuth();
  const { isDemoMode } = useDemo();
  // A text-alert pop-up in the middle of a Sasha walkthrough would cover the page she is showing.
  const { activeGuide } = useSashaGuide();
  const { pathname } = useLocation();
  const queryClient = useQueryClient();
  const [open, setOpen] = useState(false);
  const [savedPhone, setSavedPhone] = useState<string | null>(null);

  const supportSession = typeof sessionStorage !== 'undefined'
    && !!sessionStorage.getItem('impersonation_original_session');
  const eligible = !!user && !!profile && !loading && !isDemoMode
    && !supportSession && !activeGuide && isSmsPromptRoute(pathname);
  const queryKey = ['sms-opt-in-prompt', user?.id, profile?.phone ?? ''];

  const { data: state } = useQuery({
    queryKey,
    enabled: eligible,
    staleTime: 5 * 60 * 1000,
    queryFn: async () => {
      const { data, error } = await supabase.rpc('sms_opt_in_prompt_state');
      if (error) throw error;
      return data as unknown as SmsPromptState;
    },
  });

  const shouldShow = eligible && !!state && shouldShowSmsPrompt(state, new Date());
  useEffect(() => {
    if (shouldShow) setOpen(true);
  }, [shouldShow]);

  if (!open || !profile) return null;

  const accountName = profile.full_name?.trim()
    || [profile.first_name, profile.last_name].filter(Boolean).join(' ').trim();

  const close = async () => {
    setOpen(false);
    if (savedPhone) return;
    // "Not now": remember it so the pop-up does not keep coming back.
    queryClient.setQueryData<SmsPromptState>(queryKey, (current) => current && {
      ...current,
      dismissed_at: new Date().toISOString(),
      dismiss_count: current.dismiss_count + 1,
    });
    await supabase.rpc('dismiss_sms_opt_in_prompt');
  };

  const handleSaved = async (displayPhone: string, normalized: string) => {
    // Texts go only to the number on the account, so keep the account on the agreed number.
    if (normalizeConsentPhone(profile.phone || '') !== normalized) {
      await supabase.from('profiles').update({ phone: formatPhone(displayPhone) }).eq('user_id', profile.user_id);
      await refreshUserData();
    }
    setSavedPhone(displayPhone);
    queryClient.invalidateQueries({ queryKey: ['sms-opt-in-prompt'] });
  };

  return (
    <Dialog open onOpenChange={(next) => { if (!next) void close(); }}>
      <DialogContent
        data-testid="sms-opt-in-prompt"
        className="max-h-[92dvh] w-[calc(100%-1.5rem)] overflow-y-auto rounded-2xl p-5 sm:p-6"
        onInteractOutside={(event) => event.preventDefault()}
      >
        <DialogHeader className="pr-6 text-left">
          <DialogTitle>Get text alerts for your projects</DialogTitle>
          <DialogDescription>
            Field Report reminders, invoice requests, and work order, change order and approval
            updates, sent straight to your phone.
          </DialogDescription>
        </DialogHeader>

        {savedPhone ? (
          <div className="space-y-5">
            <div role="status" className="flex items-start gap-3 text-sm">
              <CheckCircle2 aria-hidden="true" className="mt-0.5 h-5 w-5 shrink-0 text-primary" />
              <p className="min-w-0">
                <strong>You're signed up.</strong> Your consent to receive OnTime Build text
                messages at <strong>{savedPhone}</strong> has been recorded. Reply STOP to any
                message to unsubscribe, or HELP for help.
              </p>
            </div>
            <Button onClick={() => setOpen(false)} className="min-h-11 w-full sm:w-auto">Done</Button>
          </div>
        ) : (
          <div className="text-sm">
            <SmsConsentForm
              idPrefix="sms-prompt"
              sourcePage={SMS_PROMPT_SOURCE_PAGE}
              prefillName={accountName}
              prefillPhone={profile.phone || ''}
              onSaved={handleSaved}
              secondaryAction={
                <Button type="button" variant="ghost" onClick={() => void close()} className="min-h-11">
                  Not now
                </Button>
              }
            />
            <p className="mt-4 text-xs text-muted-foreground">
              This number is saved to your profile. You can sign up later from Profile → Text
              message alerts.
            </p>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
