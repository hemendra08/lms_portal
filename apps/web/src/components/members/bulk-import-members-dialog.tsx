'use client';

import { Badge } from '@/components/ui/badge';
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
import { useBulkImportMembers } from '@/lib/tenancy-query';
import {
  type BulkMemberImportResult,
  type BulkMemberImportRow,
  parseCsv,
} from '@learnsphere/shared';
import { AlertCircle, CheckCircle2, Download, Loader2, Upload } from 'lucide-react';
import * as React from 'react';

interface BulkImportMembersDialogProps {
  tenantSlug: string;
  isOwner: boolean;
}

const SAMPLE_CSV = [
  'name,email,role',
  'Aarav Sharma,aarav.sharma@example.com,STUDENT',
  'Priya Nair,priya.nair@example.com,INSTRUCTOR',
].join('\n');

export function BulkImportMembersDialog({ tenantSlug, isOwner }: BulkImportMembersDialogProps) {
  const [open, setOpen] = React.useState(false);
  const [parsedRows, setParsedRows] = React.useState<BulkMemberImportRow[]>([]);
  const [parseErrors, setParseErrors] = React.useState<string[]>([]);
  const [sendWelcomeEmail, setSendWelcomeEmail] = React.useState(true);
  const [result, setResult] = React.useState<BulkMemberImportResult | null>(null);
  const [submitError, setSubmitError] = React.useState<string | null>(null);
  const fileInputRef = React.useRef<HTMLInputElement | null>(null);

  const bulkImport = useBulkImportMembers(tenantSlug);

  const handleDownloadSample = () => {
    const blob = new Blob([SAMPLE_CSV], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'members-import-template.csv';
    link.click();
    URL.revokeObjectURL(url);
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    setResult(null);
    setSubmitError(null);
    setParseErrors([]);
    setParsedRows([]);

    const file = e.target.files?.[0];
    if (!file) return;

    const text = await file.text();
    const matrix = parseCsv(text);
    if (matrix.length < 2) {
      setParseErrors(['CSV file must include a header row and at least one data row.']);
      return;
    }

    const headers = matrix[0].map((h) => h.toLowerCase().trim());
    const nameIdx = headers.indexOf('name');
    const emailIdx = headers.indexOf('email');
    const roleIdx = headers.indexOf('role');

    if (nameIdx === -1 || emailIdx === -1) {
      setParseErrors(['CSV header must contain "name" and "email" columns (and optional "role").']);
      return;
    }

    const valid: BulkMemberImportRow[] = [];
    const errors: string[] = [];

    for (let i = 1; i < matrix.length; i++) {
      const row = matrix[i];
      const name = (row[nameIdx] || '').trim();
      const email = (row[emailIdx] || '').trim();
      const rawRole = (roleIdx >= 0 ? row[roleIdx] || 'STUDENT' : 'STUDENT').trim().toUpperCase();

      if (!name || !email) {
        errors.push(`Row ${i + 1}: Missing name or email.`);
        continue;
      }

      if (!['STUDENT', 'INSTRUCTOR', 'ADMIN'].includes(rawRole)) {
        errors.push(`Row ${i + 1} (${email}): Invalid role "${rawRole}". Use STUDENT or INSTRUCTOR.`);
        continue;
      }

      if (rawRole === 'ADMIN' && !isOwner) {
        errors.push(`Row ${i + 1} (${email}): Only Owners can assign ADMIN role.`);
        continue;
      }

      valid.push({
        name,
        email,
        role: rawRole as 'STUDENT' | 'INSTRUCTOR' | 'ADMIN',
      });
    }

    setParsedRows(valid);
    setParseErrors(errors);
  };

  const handleImport = async () => {
    if (parsedRows.length === 0) return;
    setSubmitError(null);
    try {
      const res = await bulkImport.mutateAsync({
        rows: parsedRows,
        sendWelcomeEmail,
      });
      setResult(res);
    } catch (err) {
      setSubmitError(err instanceof Error ? err.message : 'Bulk import failed.');
    }
  };

  const handleReset = () => {
    setParsedRows([]);
    setParseErrors([]);
    setResult(null);
    setSubmitError(null);
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  };

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        if (!next) handleReset();
      }}
    >
      <DialogTrigger asChild>
        <Button variant="outline" className="gap-2">
          <Upload className="h-4 w-4" />
          Bulk Import CSV
        </Button>
      </DialogTrigger>
      <DialogContent className="sm:max-w-[600px] max-h-[85vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Bulk Import Members (CSV)</DialogTitle>
          <DialogDescription>
            Upload a CSV file to create student or instructor accounts in bulk and optionally send
            password-setup &amp; welcome emails.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4 py-2">
          <div className="flex items-center justify-between rounded-lg border border-border bg-muted/40 p-3">
            <div className="text-xs text-muted-foreground">
              Columns: <code className="font-mono text-foreground">name, email, role</code>{' '}
              (STUDENT / INSTRUCTOR)
            </div>
            <Button type="button" variant="ghost" size="sm" onClick={handleDownloadSample} className="gap-1.5">
              <Download className="h-3.5 w-3.5" />
              Sample CSV
            </Button>
          </div>

          <div className="space-y-2">
            <Label htmlFor="bulk-members-csv">Select CSV File</Label>
            <Input
              ref={fileInputRef}
              id="bulk-members-csv"
              type="file"
              accept=".csv,text/csv"
              onChange={handleFileChange}
            />
          </div>

          <div className="flex items-center gap-2">
            <input
              id="send-welcome-email"
              type="checkbox"
              checked={sendWelcomeEmail}
              onChange={(e) => setSendWelcomeEmail(e.target.checked)}
              className="h-4 w-4 rounded border-border"
            />
            <Label htmlFor="send-welcome-email" className="text-sm font-normal cursor-pointer">
              Send password-setup &amp; welcome email to newly created users
            </Label>
          </div>

          {parseErrors.length > 0 && (
            <div className="rounded-lg border border-destructive/30 bg-destructive/10 p-3 text-xs text-destructive space-y-1">
              <div className="flex items-center gap-1.5 font-semibold">
                <AlertCircle className="h-4 w-4" />
                CSV Validation Warnings ({parseErrors.length})
              </div>
              <ul className="list-disc pl-5 space-y-0.5">
                {parseErrors.slice(0, 5).map((err) => (
                  <li key={err}>{err}</li>
                ))}
              </ul>
            </div>
          )}

          {parsedRows.length > 0 && !result && (
            <div className="rounded-lg border border-border overflow-hidden">
              <div className="bg-muted/50 px-3 py-2 text-xs font-semibold flex items-center justify-between">
                <span>Preview ({parsedRows.length} valid rows ready)</span>
              </div>
              <div className="max-h-44 overflow-y-auto divide-y divide-border/60 text-xs">
                {parsedRows.slice(0, 20).map((r, idx) => (
                  <div key={`${r.email}-${idx}`} className="flex items-center justify-between px-3 py-1.5">
                    <div className="truncate">
                      <span className="font-medium text-foreground">{r.name}</span>{' '}
                      <span className="text-muted-foreground">({r.email})</span>
                    </div>
                    <Badge variant="outline" className="text-[10px]">
                      {r.role}
                    </Badge>
                  </div>
                ))}
              </div>
            </div>
          )}

          {submitError && (
            <div className="rounded-lg border border-destructive/30 bg-destructive/10 p-3 text-xs text-destructive flex items-center gap-2">
              <AlertCircle className="h-4 w-4 shrink-0" />
              <span>{submitError}</span>
            </div>
          )}

          {result && (
            <div className="rounded-lg border border-emerald-500/30 bg-emerald-500/10 p-3 text-xs space-y-1.5">
              <div className="flex items-center gap-1.5 font-semibold text-emerald-700 dark:text-emerald-400">
                <CheckCircle2 className="h-4 w-4" />
                Import Complete
              </div>
              <div className="grid grid-cols-2 gap-1 text-foreground">
                <span>New Users Created: <strong>{result.createdUsersCount}</strong></span>
                <span>Memberships Added: <strong>{result.addedMembershipsCount}</strong></span>
                <span>Already Active (Skipped): <strong>{result.skippedExistingCount}</strong></span>
                <span>Failed / Duplicates: <strong>{result.failedRows.length}</strong></span>
              </div>
            </div>
          )}
        </div>

        <DialogFooter>
          <Button type="button" variant="outline" onClick={() => setOpen(false)}>
            Close
          </Button>
          {!result && (
            <Button
              type="button"
              onClick={handleImport}
              disabled={parsedRows.length === 0 || bulkImport.isPending}
              className="gap-2"
            >
              {bulkImport.isPending && <Loader2 className="h-4 w-4 animate-spin" />}
              Import {parsedRows.length > 0 ? `${parsedRows.length} Members` : ''}
            </Button>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
