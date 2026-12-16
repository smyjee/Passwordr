import { Link } from "wouter";
import { AlertCircle } from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";

export default function NotFound() {
  return (
    <div className="min-h-screen w-full flex items-center justify-center bg-background">
      <Card className="w-full max-w-md mx-4">
        <CardContent className="pt-6 space-y-4">
          <div className="flex gap-2 items-center">
            <AlertCircle className="h-8 w-8 text-destructive" />
            <h1 className="text-2xl font-bold">Page not found</h1>
          </div>
          <Link href="/" className="text-sm underline text-muted-foreground hover:text-foreground">
            Back to the password checker
          </Link>
        </CardContent>
      </Card>
    </div>
  );
}
