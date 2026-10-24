import { Button } from '@/components/ui/button';
import { Card, CardDescription, CardFooter, CardHeader, CardTitle } from '@/components/ui/card';
import { FileQuestion, Home } from 'lucide-react';
import Link from 'next/link';

export default function NotFound() {
  return (
    <div className="flex min-h-[60vh] items-center justify-center p-4">
      <Card className="max-w-md w-full border-border text-center p-6">
        <CardHeader className="space-y-3 items-center">
          <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-muted text-muted-foreground">
            <FileQuestion className="h-6 w-6" />
          </div>
          <CardTitle className="text-xl font-bold">Resource Not Found</CardTitle>
          <CardDescription>
            The requested page or resource could not be found within this organization workspace.
          </CardDescription>
        </CardHeader>
        <CardFooter className="justify-center pt-2">
          <Button asChild size="sm" className="gap-2">
            <Link href="/organizations">
              <Home className="h-4 w-4" />
              <span>Back to Organizations</span>
            </Link>
          </Button>
        </CardFooter>
      </Card>
    </div>
  );
}
