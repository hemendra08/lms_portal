'use client';

import { Avatar, AvatarFallback } from '@/components/ui/avatar';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Skeleton } from '@/components/ui/skeleton';
import { Textarea } from '@/components/ui/textarea';
import {
  useApproveMembershipRequest,
  useRejectMembershipRequest,
  useTenantMembershipRequests,
} from '@/lib/tenancy-query';
import type { TenantMembershipRequestItem } from '@learnsphere/shared';
import {
  AlertCircle,
  CheckCircle2,
  Clock,
  Loader2,
  RefreshCw,
  UserCheck,
  XCircle,
} from 'lucide-react';
import * as React from 'react';

interface MembershipRequestsTabProps {
  tenantSlug: string;
  isOwner: boolean;
}

export function MembershipRequestsTab({ tenantSlug, isOwner }: MembershipRequestsTabProps) {
  const [subTab, setSubTab] = React.useState<'pending' | 'history'>('pending');

  const {
    data: pendingRequests,
    isLoading: isPendingLoading,
    isError: isPendingError,
    error: pendingError,
    refetch: refetchPending,
  } = useTenantMembershipRequests(tenantSlug, 'PENDING');

  const {
    data: historyRequests,
    isLoading: isHistoryLoading,
    refetch: refetchHistory,
  } = useTenantMembershipRequests(tenantSlug, 'ALL');

  const approveMutation = useApproveMembershipRequest(tenantSlug);
  const rejectMutation = useRejectMembershipRequest(tenantSlug);

  // Per-request role assignment state (default STUDENT)
  const [selectedRoles, setSelectedRoles] = React.useState<
    Record<string, 'STUDENT' | 'INSTRUCTOR' | 'ADMIN'>
  >({});

  // Reject dialog state
  const [rejectingRequest, setRejectingRequest] =
    React.useState<TenantMembershipRequestItem | null>(null);
  const [rejectNotes, setRejectNotes] = React.useState('');
  const [actionError, setActionError] = React.useState<string | null>(null);

  const handleRoleChange = (requestId: string, role: 'STUDENT' | 'INSTRUCTOR' | 'ADMIN') => {
    setSelectedRoles((prev) => ({ ...prev, [requestId]: role }));
  };

  const handleApprove = async (requestId: string) => {
    setActionError(null);
    const role = selectedRoles[requestId] || 'STUDENT';
    try {
      await approveMutation.mutateAsync({
        requestId,
        data: { role },
      });
      refetchPending();
      refetchHistory();
    } catch (err: unknown) {
      setActionError(err instanceof Error ? err.message : 'Failed to approve request');
    }
  };

  const handleOpenReject = (req: TenantMembershipRequestItem) => {
    setRejectingRequest(req);
    setRejectNotes('');
    setActionError(null);
  };

  const handleConfirmReject = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!rejectingRequest) return;
    setActionError(null);

    try {
      await rejectMutation.mutateAsync({
        requestId: rejectingRequest.id,
        data: { reviewNotes: rejectNotes.trim() || undefined },
      });
      setRejectingRequest(null);
      refetchPending();
      refetchHistory();
    } catch (err: unknown) {
      setActionError(err instanceof Error ? err.message : 'Failed to reject request');
    }
  };

  const pastRequests = React.useMemo(() => {
    if (!historyRequests) return [];
    return historyRequests.filter((r) => r.status !== 'PENDING');
  }, [historyRequests]);

  return (
    <div className="space-y-6">
      {/* Sub-tab navigation */}
      <div className="flex items-center gap-2 border-b border-border pb-1">
        <button
          type="button"
          onClick={() => setSubTab('pending')}
          className={`inline-flex items-center gap-2 px-3 py-1.5 text-xs font-semibold rounded-t-lg transition-colors border-b-2 -mb-[5px] ${
            subTab === 'pending'
              ? 'border-primary text-primary bg-card/60'
              : 'border-transparent text-muted-foreground hover:text-foreground'
          }`}
        >
          <Clock className="h-3.5 w-3.5" />
          <span>Pending Queue</span>
          {pendingRequests && pendingRequests.length > 0 && (
            <Badge className="bg-amber-500/15 text-amber-600 dark:text-amber-400 border-amber-500/30 text-[10px] px-1.5 py-0 h-4">
              {pendingRequests.length}
            </Badge>
          )}
        </button>

        <button
          type="button"
          onClick={() => setSubTab('history')}
          className={`inline-flex items-center gap-2 px-3 py-1.5 text-xs font-semibold rounded-t-lg transition-colors border-b-2 -mb-[5px] ${
            subTab === 'history'
              ? 'border-primary text-primary bg-card/60'
              : 'border-transparent text-muted-foreground hover:text-foreground'
          }`}
        >
          <UserCheck className="h-3.5 w-3.5" />
          <span>Decision History</span>
          {pastRequests.length > 0 && (
            <span className="text-[10px] text-muted-foreground">({pastRequests.length})</span>
          )}
        </button>
      </div>

      {actionError && (
        <div className="flex items-center gap-2 rounded-lg bg-destructive/15 p-3 text-sm text-destructive font-medium border border-destructive/20">
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span>{actionError}</span>
        </div>
      )}

      {/* SUBTAB: PENDING QUEUE */}
      {subTab === 'pending' && (
        <div className="space-y-4">
          {/* Loading */}
          {isPendingLoading && (
            <div className="space-y-3">
              {[1, 2].map((i) => (
                <Card key={i} className="border-border p-4">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-3">
                      <Skeleton className="h-10 w-10 rounded-full" />
                      <div className="space-y-1">
                        <Skeleton className="h-4 w-32" />
                        <Skeleton className="h-3 w-48" />
                      </div>
                    </div>
                    <Skeleton className="h-9 w-40" />
                  </div>
                </Card>
              ))}
            </div>
          )}

          {/* Error */}
          {!isPendingLoading && isPendingError && (
            <Card className="border-destructive/30 bg-destructive/5 text-center p-6">
              <CardHeader className="space-y-2 items-center">
                <AlertCircle className="h-6 w-6 text-destructive" />
                <CardTitle className="text-base">Unable to load pending requests</CardTitle>
                <CardDescription>
                  {pendingError instanceof Error ? pendingError.message : 'Please try again'}
                </CardDescription>
              </CardHeader>
              <Button
                onClick={() => refetchPending()}
                variant="outline"
                size="sm"
                className="gap-2"
              >
                <RefreshCw className="h-3.5 w-3.5" />
                <span>Retry</span>
              </Button>
            </Card>
          )}

          {/* Empty */}
          {!isPendingLoading &&
            !isPendingError &&
            pendingRequests &&
            pendingRequests.length === 0 && (
              <Card className="border-dashed border-2 border-border text-center p-10">
                <div className="flex flex-col items-center justify-center space-y-2">
                  <div className="h-12 w-12 rounded-full bg-emerald-500/10 text-emerald-600 flex items-center justify-center">
                    <CheckCircle2 className="h-6 w-6" />
                  </div>
                  <h3 className="font-semibold text-foreground text-base">All Caught Up!</h3>
                  <p className="text-xs text-muted-foreground max-w-sm">
                    There are no pending membership requests waiting for review. New applications
                    will appear here.
                  </p>
                </div>
              </Card>
            )}

          {/* Populated Pending Cards */}
          {!isPendingLoading &&
            !isPendingError &&
            pendingRequests &&
            pendingRequests.length > 0 && (
              <div className="space-y-3">
                {pendingRequests.map((req) => {
                  const assignedRole = selectedRoles[req.id] || 'STUDENT';
                  const isProcessing =
                    (approveMutation.isPending &&
                      approveMutation.variables?.requestId === req.id) ||
                    (rejectMutation.isPending && rejectMutation.variables?.requestId === req.id);

                  const initials = req.userName
                    ? req.userName
                        .split(' ')
                        .map((n) => n[0])
                        .join('')
                        .toUpperCase()
                        .substring(0, 2)
                    : 'U';

                  return (
                    <Card
                      key={req.id}
                      className="border-border hover:border-border/80 transition-colors"
                    >
                      <CardHeader className="pb-3">
                        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
                          <div className="flex items-center gap-3">
                            <Avatar className="h-10 w-10 border border-border">
                              <AvatarFallback className="bg-primary/10 text-primary font-bold text-xs">
                                {initials}
                              </AvatarFallback>
                            </Avatar>
                            <div>
                              <div className="flex items-center gap-2">
                                <span className="font-bold text-foreground text-sm">
                                  {req.userName}
                                </span>
                                <Badge variant="outline" className="text-[10px]">
                                  Applicant
                                </Badge>
                              </div>
                              <p className="text-xs text-muted-foreground">{req.userEmail}</p>
                              <p className="text-[11px] text-muted-foreground mt-0.5">
                                Requested on {new Date(req.createdAt).toLocaleDateString()}
                              </p>
                            </div>
                          </div>

                          {/* Approval / Rejection Controls */}
                          <div className="flex items-center gap-2 self-end sm:self-center">
                            <div className="flex items-center gap-1.5">
                              <Label
                                htmlFor={`role-${req.id}`}
                                className="text-xs text-muted-foreground sr-only"
                              >
                                Assign Role
                              </Label>
                              <Select
                                value={assignedRole}
                                onValueChange={(val) =>
                                  handleRoleChange(
                                    req.id,
                                    val as 'STUDENT' | 'INSTRUCTOR' | 'ADMIN',
                                  )
                                }
                                disabled={isProcessing}
                              >
                                <SelectTrigger className="w-[125px] h-8 text-xs">
                                  <SelectValue />
                                </SelectTrigger>
                                <SelectContent>
                                  <SelectItem value="STUDENT">Student</SelectItem>
                                  <SelectItem value="INSTRUCTOR">Instructor</SelectItem>
                                  {isOwner && <SelectItem value="ADMIN">Admin</SelectItem>}
                                </SelectContent>
                              </Select>
                            </div>

                            <Button
                              size="sm"
                              onClick={() => handleApprove(req.id)}
                              disabled={isProcessing}
                              className="h-8 gap-1.5 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold"
                            >
                              {approveMutation.isPending &&
                              approveMutation.variables?.requestId === req.id ? (
                                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                              ) : (
                                <CheckCircle2 className="h-3.5 w-3.5" />
                              )}
                              <span>Approve</span>
                            </Button>

                            <Button
                              variant="outline"
                              size="sm"
                              onClick={() => handleOpenReject(req)}
                              disabled={isProcessing}
                              className="h-8 gap-1.5 text-destructive hover:bg-destructive/10 text-xs font-semibold"
                            >
                              <XCircle className="h-3.5 w-3.5" />
                              <span>Reject</span>
                            </Button>
                          </div>
                        </div>
                      </CardHeader>

                      {req.message && (
                        <CardContent className="pt-0 pb-3 border-t border-border/40 mt-2 pt-2.5">
                          <div className="rounded-md bg-muted/40 p-2.5 text-xs">
                            <span className="font-semibold text-muted-foreground">
                              Applicant note:{' '}
                            </span>
                            <span className="text-foreground italic">
                              &ldquo;{req.message}&rdquo;
                            </span>
                          </div>
                        </CardContent>
                      )}
                    </Card>
                  );
                })}
              </div>
            )}
        </div>
      )}

      {/* SUBTAB: DECISION HISTORY */}
      {subTab === 'history' && (
        <div className="space-y-4">
          {isHistoryLoading && (
            <div className="space-y-2">
              {[1, 2].map((i) => (
                <Skeleton key={i} className="h-16 w-full rounded-md" />
              ))}
            </div>
          )}

          {!isHistoryLoading && pastRequests.length === 0 && (
            <div className="p-8 text-center border rounded-lg border-dashed text-muted-foreground text-xs">
              No historical requests found.
            </div>
          )}

          {!isHistoryLoading && pastRequests.length > 0 && (
            <>
              {/* Mobile Stacked Cards */}
              <div className="md:hidden space-y-2.5">
                {pastRequests.map((req) => (
                  <div
                    key={req.id}
                    className="rounded-lg border border-border bg-card p-3.5 space-y-2 text-xs"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="font-semibold text-foreground truncate">{req.userName}</div>
                        <div className="text-muted-foreground truncate">{req.userEmail}</div>
                      </div>
                      <Badge
                        variant={
                          req.status === 'APPROVED'
                            ? 'default'
                            : req.status === 'REJECTED'
                              ? 'destructive'
                              : 'secondary'
                        }
                        className="text-[10px] uppercase font-bold shrink-0"
                      >
                        {req.status}
                      </Badge>
                    </div>
                    {req.status === 'APPROVED' ? (
                      <div className="font-semibold text-emerald-600 dark:text-emerald-400">
                        Granted {req.appliedRole}
                      </div>
                    ) : req.reviewNotes ? (
                      <p className="text-muted-foreground italic">&ldquo;{req.reviewNotes}&rdquo;</p>
                    ) : null}
                    <div className="flex items-center justify-between text-[11px] text-muted-foreground pt-1 border-t border-border/60">
                      <span>Submitted {new Date(req.createdAt).toLocaleDateString()}</span>
                      <span>
                        Decided {req.reviewedAt ? new Date(req.reviewedAt).toLocaleDateString() : '—'}
                      </span>
                    </div>
                  </div>
                ))}
              </div>

              {/* Desktop Table */}
              <div className="hidden md:block overflow-x-auto border border-border rounded-lg">
                <table className="w-full text-left text-xs">
                  <thead className="bg-muted/50 uppercase text-muted-foreground border-b border-border">
                    <tr>
                      <th scope="col" className="px-4 py-2.5 font-semibold">
                        Applicant
                      </th>
                      <th scope="col" className="px-4 py-2.5 font-semibold">
                        Status
                      </th>
                      <th scope="col" className="px-4 py-2.5 font-semibold">
                        Role / Notes
                      </th>
                      <th scope="col" className="px-4 py-2.5 font-semibold">
                        Submitted
                      </th>
                      <th scope="col" className="px-4 py-2.5 font-semibold">
                        Decided
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {pastRequests.map((req) => (
                      <tr key={req.id} className="hover:bg-muted/20">
                        <td className="px-4 py-3">
                          <div className="font-medium text-foreground">{req.userName}</div>
                          <div className="text-muted-foreground">{req.userEmail}</div>
                        </td>
                        <td className="px-4 py-3">
                          <Badge
                            variant={
                              req.status === 'APPROVED'
                                ? 'default'
                                : req.status === 'REJECTED'
                                  ? 'destructive'
                                  : 'secondary'
                            }
                            className="text-[10px] uppercase font-bold"
                          >
                            {req.status}
                          </Badge>
                        </td>
                        <td className="px-4 py-3 max-w-xs">
                          {req.status === 'APPROVED' ? (
                            <span className="font-semibold text-emerald-600 dark:text-emerald-400">
                              Granted {req.appliedRole}
                            </span>
                          ) : req.reviewNotes ? (
                            <span className="text-muted-foreground italic truncate block">
                              &ldquo;{req.reviewNotes}&rdquo;
                            </span>
                          ) : (
                            <span className="text-muted-foreground">—</span>
                          )}
                        </td>
                        <td className="px-4 py-3 text-muted-foreground">
                          {new Date(req.createdAt).toLocaleDateString()}
                        </td>
                        <td className="px-4 py-3 text-muted-foreground">
                          {req.reviewedAt ? new Date(req.reviewedAt).toLocaleDateString() : '—'}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          )}
        </div>
      )}

      {/* Reject Modal */}
      <Dialog
        open={Boolean(rejectingRequest)}
        onOpenChange={(open) => !open && setRejectingRequest(null)}
      >
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="text-base font-bold text-destructive flex items-center gap-2">
              <XCircle className="h-5 w-5" />
              <span>Reject Membership Request</span>
            </DialogTitle>
            <DialogDescription className="text-xs">
              Rejecting applicant <strong>{rejectingRequest?.userName}</strong> (
              {rejectingRequest?.userEmail}). You may optionally provide a feedback note explaining
              the decision.
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={handleConfirmReject} className="space-y-4 py-2">
            <div className="space-y-2">
              <Label htmlFor="reject-notes" className="text-xs">
                Feedback Note to Applicant <span className="text-muted-foreground">(Optional)</span>
              </Label>
              <Textarea
                id="reject-notes"
                placeholder="e.g. Prerequisites not met, or cohort is currently restricted to pre-registered students."
                value={rejectNotes}
                onChange={(e) => setRejectNotes(e.target.value)}
                maxLength={500}
                rows={3}
                disabled={rejectMutation.isPending}
              />
            </div>

            <DialogFooter className="gap-2 sm:gap-0 pt-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setRejectingRequest(null)}
                disabled={rejectMutation.isPending}
              >
                Cancel
              </Button>
              <Button
                type="submit"
                variant="destructive"
                size="sm"
                disabled={rejectMutation.isPending}
                className="gap-2"
              >
                {rejectMutation.isPending && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                <span>{rejectMutation.isPending ? 'Rejecting...' : 'Confirm Rejection'}</span>
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
