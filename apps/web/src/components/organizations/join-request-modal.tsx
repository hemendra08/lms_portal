'use client';

import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { useSubmitMembershipRequest } from '@/lib/tenancy-query';
import type { DiscoverableOrgItem } from '@learnsphere/shared';
import { AlertCircle, CheckCircle, Loader2 } from 'lucide-react';
import * as React from 'react';

interface JoinRequestModalProps {
  organization: DiscoverableOrgItem | null;
  isOpen: boolean;
  onClose: () => void;
  onSuccess?: () => void;
}

export function JoinRequestModal({
  organization,
  isOpen,
  onClose,
  onSuccess,
}: JoinRequestModalProps) {
  const [message, setMessage] = React.useState('');
  const [error, setError] = React.useState<string | null>(null);
  const [isSuccess, setIsSuccess] = React.useState(false);

  const submitMutation = useSubmitMembershipRequest();

  React.useEffect(() => {
    if (isOpen) {
      setMessage('');
      setError(null);
      setIsSuccess(false);
    }
  }, [isOpen]);

  if (!organization) return null;

  const isOpenJoin = organization.membershipPolicy === 'OPEN_JOIN';

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    try {
      await submitMutation.mutateAsync({
        organizationId: organization.id,
        data: { message: message.trim() || undefined },
      });
      setIsSuccess(true);
      setTimeout(() => {
        onClose();
        if (onSuccess) onSuccess();
      }, 1500);
    } catch (err: unknown) {
      setError(
        err instanceof Error
          ? err.message
          : 'Failed to submit membership request. Please try again.',
      );
    }
  };

  return (
    <Dialog open={isOpen} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="text-xl">
            {isOpenJoin ? 'Join Organization' : 'Request to Join'}
          </DialogTitle>
          <DialogDescription>
            {isOpenJoin ? (
              <span>
                You are about to join <strong>{organization.name}</strong> immediately as a student.
              </span>
            ) : (
              <span>
                Submit a request to join <strong>{organization.name}</strong>. Organization
                administrators will review your application.
              </span>
            )}
          </DialogDescription>
        </DialogHeader>

        {isSuccess ? (
          <div className="py-6 flex flex-col items-center justify-center text-center space-y-2">
            <div className="h-12 w-12 rounded-full bg-emerald-100 text-emerald-600 flex items-center justify-center dark:bg-emerald-950 dark:text-emerald-400">
              <CheckCircle className="h-6 w-6" />
            </div>
            <h4 className="font-semibold text-lg">
              {isOpenJoin ? 'Welcome to the organization!' : 'Request Submitted!'}
            </h4>
            <p className="text-sm text-muted-foreground">
              {isOpenJoin
                ? 'Your membership is now active.'
                : 'You will be notified once an administrator reviews your application.'}
            </p>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-4 py-2">
            {error && (
              <div className="flex items-center gap-2 rounded-lg bg-destructive/15 p-3 text-sm text-destructive font-medium border border-destructive/20">
                <AlertCircle className="h-4 w-4 shrink-0" />
                <span>{error}</span>
              </div>
            )}

            {!isOpenJoin && (
              <div className="space-y-2">
                <Label htmlFor="applicant-message">
                  Message to Admins{' '}
                  <span className="text-muted-foreground text-xs font-normal">(Optional)</span>
                </Label>
                <Textarea
                  id="applicant-message"
                  placeholder="Introduce yourself or share why you'd like to join..."
                  value={message}
                  onChange={(e) => setMessage(e.target.value)}
                  maxLength={500}
                  rows={4}
                  disabled={submitMutation.isPending}
                />
                <div className="flex justify-between text-xs text-muted-foreground">
                  <span>Admins will see this note with your profile name and email</span>
                  <span>{message.length} / 500</span>
                </div>
              </div>
            )}

            <DialogFooter className="gap-2 sm:gap-0 pt-2">
              <Button
                type="button"
                variant="outline"
                onClick={onClose}
                disabled={submitMutation.isPending}
              >
                Cancel
              </Button>
              <Button type="submit" disabled={submitMutation.isPending} className="gap-2">
                {submitMutation.isPending && <Loader2 className="h-4 w-4 animate-spin" />}
                <span>
                  {submitMutation.isPending
                    ? 'Submitting...'
                    : isOpenJoin
                      ? 'Join Now'
                      : 'Send Request'}
                </span>
              </Button>
            </DialogFooter>
          </form>
        )}
      </DialogContent>
    </Dialog>
  );
}
