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
import { useBulkImportQuizQuestions } from '@/lib/quiz-query';
import { type CreateQuizQuestionInput, parseCsv } from '@learnsphere/shared';
import { AlertCircle, CheckCircle2, Download, Loader2, Upload } from 'lucide-react';
import * as React from 'react';

interface BulkImportQuestionsDialogProps {
  tenantSlug: string;
  quizId: string;
}

const SAMPLE_QUIZ_CSV = [
  'question_text,question_type,points,option_1,option_2,option_3,option_4,correct_options,explanation',
  '"What is the time complexity of binary search?",SINGLE_CHOICE,5,"O(log n)","O(n)","O(n^2)","O(1)",1,"Binary search halves the search space each step."',
  '"Which HTTP methods are idempotent?",MULTIPLE_CHOICE,10,"GET","PUT","POST","DELETE","1;2;4","GET, PUT, and DELETE are idempotent."',
].join('\n');

export function BulkImportQuestionsDialog({ tenantSlug, quizId }: BulkImportQuestionsDialogProps) {
  const [open, setOpen] = React.useState(false);
  const [questions, setQuestions] = React.useState<CreateQuizQuestionInput[]>([]);
  const [parseErrors, setParseErrors] = React.useState<string[]>([]);
  const [importedCount, setImportedCount] = React.useState<number | null>(null);
  const [submitError, setSubmitError] = React.useState<string | null>(null);
  const fileInputRef = React.useRef<HTMLInputElement | null>(null);

  const bulkImport = useBulkImportQuizQuestions(tenantSlug, quizId);

  const handleDownloadSample = () => {
    const blob = new Blob([SAMPLE_QUIZ_CSV], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'quiz-questions-template.csv';
    link.click();
    URL.revokeObjectURL(url);
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    setQuestions([]);
    setParseErrors([]);
    setImportedCount(null);
    setSubmitError(null);

    const file = e.target.files?.[0];
    if (!file) return;

    const text = await file.text();
    const matrix = parseCsv(text);
    if (matrix.length < 2) {
      setParseErrors(['CSV file must include a header row and at least one question row.']);
      return;
    }

    const headers = matrix[0].map((h) => h.toLowerCase().trim());
    const idx = (name: string) => headers.indexOf(name);

    const qTextIdx = idx('question_text');
    const qTypeIdx = idx('question_type');
    const pointsIdx = idx('points');
    const optIdxs = [idx('option_1'), idx('option_2'), idx('option_3'), idx('option_4')];
    const correctIdx = idx('correct_options');
    const explanationIdx = idx('explanation');

    if (qTextIdx === -1 || optIdxs[0] === -1 || optIdxs[1] === -1 || correctIdx === -1) {
      setParseErrors([
        'CSV header must include question_text, option_1, option_2, and correct_options.',
      ]);
      return;
    }

    const parsed: CreateQuizQuestionInput[] = [];
    const errors: string[] = [];

    for (let r = 1; r < matrix.length; r++) {
      const row = matrix[r];
      const questionText = (row[qTextIdx] || '').trim();
      const rawType = (qTypeIdx >= 0 ? row[qTypeIdx] || 'SINGLE_CHOICE' : 'SINGLE_CHOICE')
        .trim()
        .toUpperCase();
      const rawPointsStr = pointsIdx >= 0 ? (row[pointsIdx] || '').trim() : '';
      let points = 1;
      if (rawPointsStr !== '') {
        const pointsRaw = Number(rawPointsStr);
        if (!Number.isInteger(pointsRaw) || pointsRaw < 1) {
          errors.push(`Row ${r + 1}: points "${rawPointsStr}" must be a positive integer.`);
          continue;
        }
        points = pointsRaw;
      }
      const explanation = explanationIdx >= 0 ? (row[explanationIdx] || '').trim() || null : null;

      if (!questionText) {
        errors.push(`Row ${r + 1}: question_text is empty.`);
        continue;
      }

      if (rawType !== 'SINGLE_CHOICE' && rawType !== 'MULTIPLE_CHOICE') {
        errors.push(`Row ${r + 1}: Invalid question_type "${rawType}".`);
        continue;
      }

      const rawCorrectTokens = (row[correctIdx] || '')
        .split(/[;|,]/)
        .map((s) => s.trim())
        .filter(Boolean);
      const parsedCorrectNums = rawCorrectTokens.map((s) => Number(s));
      if (
        rawCorrectTokens.length === 0 ||
        parsedCorrectNums.some((n) => !Number.isInteger(n) || n < 1 || n > 4)
      ) {
        errors.push(`Row ${r + 1}: correct_options must contain valid option numbers (1-4).`);
        continue;
      }
      const correctSet = new Set(parsedCorrectNums);

      const optionSlots = optIdxs.map((colIdx, optPos) => {
        const textVal = colIdx >= 0 ? (row[colIdx] || '').trim() : '';
        if (!textVal) return null;
        return {
          slot: optPos + 1,
          optionText: textVal,
          isCorrect: correctSet.has(optPos + 1),
          sortOrder: optPos,
        };
      });
      const options = optionSlots
        .filter((o): o is NonNullable<typeof o> => o !== null)
        .map(({ optionText, isCorrect, sortOrder }) => ({ optionText, isCorrect, sortOrder }));
      const populatedSlots = new Set(
        optionSlots.filter((o): o is NonNullable<typeof o> => o !== null).map((o) => o.slot),
      );
      const invalidCorrectSlots = [...correctSet].filter((slot) => !populatedSlots.has(slot));
      if (invalidCorrectSlots.length > 0) {
        errors.push(
          `Row ${r + 1}: correct_options references empty option(s): ${invalidCorrectSlots.join(', ')}.`,
        );
        continue;
      }

      if (options.length < 2) {
        errors.push(`Row ${r + 1}: At least 2 non-empty options are required.`);
        continue;
      }

      const correctCount = options.filter((o) => o.isCorrect).length;
      if (correctCount === 0) {
        errors.push(`Row ${r + 1}: Specify at least one valid correct_options index (1-4).`);
        continue;
      }

      if (rawType === 'SINGLE_CHOICE' && correctCount !== 1) {
        errors.push(`Row ${r + 1}: SINGLE_CHOICE must have exactly 1 correct option.`);
        continue;
      }

      parsed.push({
        questionText,
        questionType: rawType,
        points,
        explanation,
        sortOrder: parsed.length,
        options,
      });
    }

    setQuestions(parsed);
    setParseErrors(errors);
  };

  const handleImport = async () => {
    if (questions.length === 0) return;
    setSubmitError(null);
    try {
      const res = await bulkImport.mutateAsync({ questions });
      setImportedCount(res.importedCount);
    } catch (err) {
      setSubmitError(err instanceof Error ? err.message : 'Failed to import quiz questions.');
    }
  };

  const handleReset = () => {
    setQuestions([]);
    setParseErrors([]);
    setImportedCount(null);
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
        <Button variant="outline" className="flex items-center gap-2">
          <Upload className="h-4 w-4" />
          Import CSV
        </Button>
      </DialogTrigger>
      <DialogContent className="sm:max-w-[640px] max-h-[85vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Import Quiz Questions from CSV</DialogTitle>
          <DialogDescription>
            Upload a CSV file to add multiple questions and answer options at once.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4 py-2">
          <div className="flex items-center justify-between rounded-lg border border-border bg-muted/40 p-3">
            <div className="text-xs text-muted-foreground">
              Use <code className="font-mono text-foreground">correct_options</code> like{' '}
              <code className="font-mono">1</code> or <code className="font-mono">1;3</code>
            </div>
            <Button type="button" variant="ghost" size="sm" onClick={handleDownloadSample} className="gap-1.5">
              <Download className="h-3.5 w-3.5" />
              Sample CSV
            </Button>
          </div>

          <div className="space-y-2">
            <Label htmlFor="bulk-quiz-csv">Select CSV File</Label>
            <Input
              ref={fileInputRef}
              id="bulk-quiz-csv"
              type="file"
              accept=".csv,text/csv"
              onChange={handleFileChange}
            />
          </div>

          {parseErrors.length > 0 && (
            <div className="rounded-lg border border-destructive/30 bg-destructive/10 p-3 text-xs text-destructive space-y-1">
              <div className="flex items-center gap-1.5 font-semibold">
                <AlertCircle className="h-4 w-4" />
                Validation Issues ({parseErrors.length})
              </div>
              <ul className="list-disc pl-5 space-y-0.5">
                {parseErrors.slice(0, 5).map((err) => (
                  <li key={err}>{err}</li>
                ))}
              </ul>
            </div>
          )}

          {questions.length > 0 && importedCount === null && (
            <div className="rounded-lg border border-border overflow-hidden">
              <div className="bg-muted/50 px-3 py-2 text-xs font-semibold">
                Preview ({questions.length} questions ready to import)
              </div>
              <div className="max-h-48 overflow-y-auto divide-y divide-border/60 text-xs">
                {questions.slice(0, 20).map((q, i) => (
                  <div key={`${q.questionText}-${i}`} className="flex items-center justify-between px-3 py-2 gap-2">
                    <span className="truncate font-medium text-foreground">
                      {i + 1}. {q.questionText}
                    </span>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <Badge variant="outline" className="text-[10px]">
                        {q.questionType === 'SINGLE_CHOICE' ? 'Single' : 'Multi'}
                      </Badge>
                      <Badge variant="secondary" className="text-[10px]">
                        {q.points} pts · {q.options.length} opts
                      </Badge>
                    </div>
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

          {importedCount !== null && (
            <div className="rounded-lg border border-emerald-500/30 bg-emerald-500/10 p-3 text-xs flex items-center gap-2 text-emerald-700 dark:text-emerald-400">
              <CheckCircle2 className="h-4 w-4 shrink-0" />
              <span>Successfully imported <strong>{importedCount}</strong> questions into this quiz.</span>
            </div>
          )}
        </div>

        <DialogFooter>
          <Button type="button" variant="outline" onClick={() => setOpen(false)}>
            Close
          </Button>
          {importedCount === null && (
            <Button
              type="button"
              onClick={handleImport}
              disabled={questions.length === 0 || bulkImport.isPending}
              className="gap-2"
            >
              {bulkImport.isPending && <Loader2 className="h-4 w-4 animate-spin" />}
              Import {questions.length > 0 ? `${questions.length} Questions` : ''}
            </Button>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
