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
import {
  useNotificationPreferences,
  useUpdateNotificationPreferences,
} from '@/lib/notifications-query';
import { AlertCircle, Bell, Check, Loader2, ShieldCheck } from 'lucide-react';
import React, { useEffect, useState } from 'react';

interface NotificationPreferencesDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export function NotificationPreferencesDialog({
  open,
  onOpenChange,
}: NotificationPreferencesDialogProps) {
  const { data: prefs, isLoading } = useNotificationPreferences();
  const updateMutation = useUpdateNotificationPreferences();

  const [formState, setFormState] = useState({
    emailAlerts: true,
    announcements: true,
    assignmentUpdates: true,
    quizResults: true,
    courseEnrollments: true,
  });

  const [savedSuccess, setSavedSuccess] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);

  useEffect(() => {
    if (prefs) {
      setFormState({
        emailAlerts: prefs.emailAlerts,
        announcements: prefs.announcements,
        assignmentUpdates: prefs.assignmentUpdates,
        quizResults: prefs.quizResults,
        courseEnrollments: prefs.courseEnrollments,
      });
    }
  }, [prefs]);

  useEffect(() => {
    if (open) {
      setSaveError(null);
      setSavedSuccess(false);
    }
  }, [open]);

  const handleToggle = (key: keyof typeof formState) => {
    setFormState((prev) => ({ ...prev, [key]: !prev[key] }));
    setSavedSuccess(false);
    setSaveError(null);
  };

  const handleSave = async () => {
    setSaveError(null);
    try {
      await updateMutation.mutateAsync(formState);
      setSavedSuccess(true);
      setTimeout(() => {
        setSavedSuccess(false);
        onOpenChange(false);
      }, 800);
    } catch (err: unknown) {
      setSaveError(
        err instanceof Error ? err.message : 'Failed to save notification preferences.',
      );
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <div className="flex items-center gap-2">
            <div className="p-2 rounded-full bg-primary/10 text-primary">
              <Bell className="h-5 w-5" />
            </div>
            <div>
              <DialogTitle className="text-lg">Notification Preferences</DialogTitle>
              <DialogDescription className="text-sm">
                Control which notifications you receive in-app and via email.
              </DialogDescription>
            </div>
          </div>
        </DialogHeader>

        {isLoading ? (
          <div className="flex items-center justify-center py-8">
            <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
          </div>
        ) : (
          <div className="space-y-4 py-2">
            {/* Preference items */}
            <div className="divide-y divide-border rounded-lg border bg-card p-3">
              {/* Email Alerts */}
              <div className="flex items-center justify-between py-3 first:pt-0">
                <div className="space-y-0.5 pr-4">
                  <p className="text-sm font-medium">Email Alerts</p>
                  <p className="text-xs text-muted-foreground">
                    Receive email digests and alerts for key academic activities.
                  </p>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={formState.emailAlerts}
                  onClick={() => handleToggle('emailAlerts')}
                  className={`relative inline-flex h-6 w-11 flex-shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none focus:ring-2 focus:ring-primary focus:ring-offset-2 ${
                    formState.emailAlerts ? 'bg-primary' : 'bg-muted'
                  }`}
                >
                  <span
                    className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-background shadow ring-0 transition duration-200 ease-in-out ${
                      formState.emailAlerts ? 'translate-x-5' : 'translate-x-0'
                    }`}
                  />
                </button>
              </div>

              {/* Course Announcements */}
              <div className="flex items-center justify-between py-3">
                <div className="space-y-0.5 pr-4">
                  <p className="text-sm font-medium">Announcements</p>
                  <p className="text-xs text-muted-foreground">
                    Organization and course announcements from instructors and admins.
                  </p>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={formState.announcements}
                  onClick={() => handleToggle('announcements')}
                  className={`relative inline-flex h-6 w-11 flex-shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none focus:ring-2 focus:ring-primary focus:ring-offset-2 ${
                    formState.announcements ? 'bg-primary' : 'bg-muted'
                  }`}
                >
                  <span
                    className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-background shadow ring-0 transition duration-200 ease-in-out ${
                      formState.announcements ? 'translate-x-5' : 'translate-x-0'
                    }`}
                  />
                </button>
              </div>

              {/* Assignment Updates */}
              <div className="flex items-center justify-between py-3">
                <div className="space-y-0.5 pr-4">
                  <p className="text-sm font-medium">Assignment Evaluations</p>
                  <p className="text-xs text-muted-foreground">
                    Alerts when your assignment submission is graded or feedback is posted.
                  </p>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={formState.assignmentUpdates}
                  onClick={() => handleToggle('assignmentUpdates')}
                  className={`relative inline-flex h-6 w-11 flex-shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none focus:ring-2 focus:ring-primary focus:ring-offset-2 ${
                    formState.assignmentUpdates ? 'bg-primary' : 'bg-muted'
                  }`}
                >
                  <span
                    className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-background shadow ring-0 transition duration-200 ease-in-out ${
                      formState.assignmentUpdates ? 'translate-x-5' : 'translate-x-0'
                    }`}
                  />
                </button>
              </div>

              {/* Quiz Results */}
              <div className="flex items-center justify-between py-3">
                <div className="space-y-0.5 pr-4">
                  <p className="text-sm font-medium">Quiz Scoring</p>
                  <p className="text-xs text-muted-foreground">
                    Immediate notification when quiz attempts are evaluated.
                  </p>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={formState.quizResults}
                  onClick={() => handleToggle('quizResults')}
                  className={`relative inline-flex h-6 w-11 flex-shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none focus:ring-2 focus:ring-primary focus:ring-offset-2 ${
                    formState.quizResults ? 'bg-primary' : 'bg-muted'
                  }`}
                >
                  <span
                    className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-background shadow ring-0 transition duration-200 ease-in-out ${
                      formState.quizResults ? 'translate-x-5' : 'translate-x-0'
                    }`}
                  />
                </button>
              </div>

              {/* Course Enrollments */}
              <div className="flex items-center justify-between py-3 last:pb-0">
                <div className="space-y-0.5 pr-4">
                  <p className="text-sm font-medium">Course Enrollments</p>
                  <p className="text-xs text-muted-foreground">
                    Confirmations when enrolled in a new course or assigned by faculty.
                  </p>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={formState.courseEnrollments}
                  onClick={() => handleToggle('courseEnrollments')}
                  className={`relative inline-flex h-6 w-11 flex-shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none focus:ring-2 focus:ring-primary focus:ring-offset-2 ${
                    formState.courseEnrollments ? 'bg-primary' : 'bg-muted'
                  }`}
                >
                  <span
                    className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-background shadow ring-0 transition duration-200 ease-in-out ${
                      formState.courseEnrollments ? 'translate-x-5' : 'translate-x-0'
                    }`}
                  />
                </button>
              </div>
            </div>

            {/* Mandatory security note */}
            <div className="flex items-start gap-2 rounded-md bg-muted/60 p-3 text-xs text-muted-foreground">
              <ShieldCheck className="h-4 w-4 mt-0.5 text-primary shrink-0" />
              <span>
                Security notices, organization membership decisions,
                and invitation statuses cannot be disabled to protect your account safety.
              </span>
            </div>

            {saveError && (
              <div className="flex items-center gap-2 rounded-md border border-destructive/30 bg-destructive/10 p-3 text-xs text-destructive">
                <AlertCircle className="h-4 w-4 shrink-0" />
                <span>{saveError}</span>
              </div>
            )}
          </div>
        )}

        <DialogFooter className="flex items-center sm:justify-between">
          <Button variant="ghost" size="sm" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button
            size="sm"
            onClick={handleSave}
            disabled={updateMutation.isPending || isLoading}
            className="min-w-24"
          >
            {updateMutation.isPending ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : savedSuccess ? (
              <span className="flex items-center gap-1 text-xs">
                <Check className="h-3.5 w-3.5" /> Saved
              </span>
            ) : (
              'Save Preferences'
            )}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
