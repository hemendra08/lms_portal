'use client';

import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { ApiError } from '@/lib/api-client';
import { useInviteMember } from '@/lib/tenancy-query';
import { AlertCircle, Check, Copy, Loader2, Mail, UserPlus } from 'lucide-react';
import * as React from 'react';

interface InviteMemberDialogProps {
  tenantSlug: string;
}

export function InviteMemberDialog({ tenantSlug }: InviteMemberDialogProps) {
  const [open, setOpen] = React.useState(false);
  const [email, setEmail] = React.useState('');
  const [role, setRole] = React.useState<'ADMIN' | 'INSTRUCTOR' | 'STUDENT'>('STUDENT');
  const [error, setError] = React.useState<string | null>(null);
  const [createdInvite, setCreatedInvite] = React.useState<{
    token: string;
    email: string;
    role: string;
    expiresAt: string;
  } | null>(null);
  const [copied, setCopied] = React.useState(false);

  const inviteMutation = useInviteMember(tenantSlug);

  const handleOpenChange = (newOpen: boolean) => {
    setOpen(newOpen);
    if (!newOpen) {
      // Reset state on close
      setEmail('');
      setRole('STUDENT');
      setError(null);
      setCreatedInvite(null);
      setCopied(false);
    }
  };

  const handleInvite = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!email || !email.includes('@')) {
      setError('Please provide a valid email address');
      return;
    }

    try {
      const res = await inviteMutation.mutateAsync({
        email: email.trim().toLowerCase(),
        role,
      });

      setCreatedInvite(res);
    } catch (err: unknown) {
      if (err instanceof ApiError) {
        setError(err.message);
      } else {
        setError(err instanceof Error ? err.message : 'Failed to send invitation');
      }
    }
  };

  const inviteUrl = createdInvite
    ? `${typeof window !== 'undefined' ? window.location.origin : ''}/invite/${createdInvite.token}`
    : '';

  const handleCopyLink = async () => {
    if (!inviteUrl) return;
    await navigator.clipboard.writeText(inviteUrl);
    setCopied(true);
    setTimeout(() => setCopied(false), 2500);
  };

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogTrigger asChild>
        <Button size="sm" className="gap-2">
          <UserPlus className="h-4 w-4" />
          <span>Invite Member</span>
        </Button>
      </DialogTrigger>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Mail className="h-5 w-5 text-primary" />
            <span>Invite New Member</span>
          </DialogTitle>
          <DialogDescription>
            Grant access to this workspace. The invitee will receive a secure token to accept.
          </DialogDescription>
        </DialogHeader>

        {createdInvite ? (
          <div className="space-y-4 py-2">
            <div className="rounded-lg bg-emerald-500/10 border border-emerald-500/20 p-4 space-y-2">
              <div className="flex items-center gap-2 text-emerald-700 dark:text-emerald-400 font-semibold text-sm">
                <Check className="h-4 w-4" />
                <span>Invitation Created Successfully!</span>
              </div>
              <p className="text-xs text-muted-foreground">
                An invitation token has been generated for{' '}
                <span className="font-semibold text-foreground">{createdInvite.email}</span> with
                role <span className="font-semibold text-foreground">{createdInvite.role}</span>.
              </p>
            </div>

            <div className="space-y-2">
              <Label className="text-xs">Direct Invitation Acceptance Link</Label>
              <div className="flex items-center gap-2">
                <Input readOnly value={inviteUrl} className="font-mono text-xs bg-muted" />
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={handleCopyLink}
                  className="shrink-0 gap-1.5"
                >
                  {copied ? (
                    <Check className="h-4 w-4 text-emerald-600" />
                  ) : (
                    <Copy className="h-4 w-4" />
                  )}
                  <span>{copied ? 'Copied' : 'Copy'}</span>
                </Button>
              </div>
              <p className="text-[11px] text-muted-foreground">
                Share this link with the recipient to complete their onboarding into this tenant.
              </p>
            </div>

            <DialogFooter className="pt-2">
              <Button onClick={() => handleOpenChange(false)} className="w-full">
                Done
              </Button>
            </DialogFooter>
          </div>
        ) : (
          <form onSubmit={handleInvite} className="space-y-4 py-2">
            {error && (
              <div className="flex items-center gap-2 rounded-lg bg-destructive/15 p-3 text-sm text-destructive font-medium border border-destructive/20">
                <AlertCircle className="h-4 w-4 shrink-0" />
                <span>{error}</span>
              </div>
            )}

            <div className="space-y-2">
              <Label htmlFor="invite-email">Member Email Address</Label>
              <Input
                id="invite-email"
                type="email"
                placeholder="colleague@institution.edu"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                disabled={inviteMutation.isPending}
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="invite-role">Assigned Workspace Role</Label>
              <Select
                value={role}
                onValueChange={(val) => setRole(val as 'ADMIN' | 'INSTRUCTOR' | 'STUDENT')}
                disabled={inviteMutation.isPending}
              >
                <SelectTrigger id="invite-role">
                  <SelectValue placeholder="Select a role" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="STUDENT">Student (Course Consumer)</SelectItem>
                  <SelectItem value="INSTRUCTOR">Instructor (Course Author)</SelectItem>
                  <SelectItem value="ADMIN">Admin (Full Tenant Access)</SelectItem>
                </SelectContent>
              </Select>
              <p className="text-[11px] text-muted-foreground">
                Owners cannot be invited directly; owner transfer is an administrative operation.
              </p>
            </div>

            <DialogFooter className="pt-4">
              <Button
                type="button"
                variant="ghost"
                onClick={() => handleOpenChange(false)}
                disabled={inviteMutation.isPending}
              >
                Cancel
              </Button>
              <Button type="submit" disabled={inviteMutation.isPending || !email}>
                {inviteMutation.isPending ? (
                  <>
                    <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                    Generating Invite...
                  </>
                ) : (
                  'Create Invitation'
                )}
              </Button>
            </DialogFooter>
          </form>
        )}
      </DialogContent>
    </Dialog>
  );
}
