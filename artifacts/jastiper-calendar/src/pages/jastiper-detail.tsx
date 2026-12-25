import { useParams, useLocation, Link } from "wouter";
import { format } from "date-fns";
import { id as localeId } from "date-fns/locale";
import { useState } from "react";
import {
  useProfile,
  useDeleteProfile,
  type JastiperBatch,
} from "@/hooks/use-api";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { cn, batchSeq } from "@/lib/utils";
import {
  Loader2, 
  ArrowLeft, 
  MapPin, 
  MessageSquare,
  Pencil, 
  Trash2, 
  CalendarDays,
  Plus,
  ChevronRight,
  Clock,
  Plane,
} from "lucide-react";
import { useToast } from "@/hooks/use-toast";

const statusColors: Record<string, string> = {
  deal: "bg-blue-50 text-blue-600 border-blue-100",
  berangkat: "bg-indigo-50 text-indigo-600 border-indigo-100",
  beli: "bg-purple-50 text-purple-600 border-purple-100",
  kirim: "bg-orange-50 text-orange-600 border-orange-100",
  selesai: "bg-emerald-50 text-emerald-700 border-emerald-100",
};

export default function JastiperDetail() {
  const { id: idStr } = useParams();
  const id = Number(idStr);
  const [, setLocation] = useLocation();
  const { toast } = useToast();

  const { data, isLoading } = useProfile(id);
  const profile = data?.profile;
  const batches = data?.batches || [];

  const deleteMutation = useDeleteProfile();

  if (isLoading) {
    return (
      <div className="flex justify-center py-20">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
      </div>
    );
  }

  if (!profile) {
    return (
      <div className="flex flex-col items-center py-20 text-center">
        <p className="font-bold text-muted-foreground">Jastiper not found.</p>
        <Button variant="ghost" className="mt-4 rounded-xl" onClick={() => setLocation("/jastipers")}>
          Back to List
        </Button>
      </div>
    );
  }

  const handleDelete = () => {
    if (confirm("Delete this profile?")) {
      deleteMutation.mutate(id, {
        onSuccess: () => {
          toast({ title: "Profile deleted" });
          setLocation("/jastipers");
        },
      });
    }
  };

  return (
    <div className="space-y-8">
      {/* Back + actions */}
      <div className="flex items-center justify-between">
        <Button
          variant="ghost"
          size="sm"
          className="gap-2 text-muted-foreground hover:text-foreground rounded-xl"
          onClick={() => setLocation("/jastipers")}
        >
          <ArrowLeft className="h-4 w-4" />
          Back to List
        </Button>
        <div className="flex items-center gap-2">
          <Button variant="outline" size="sm" className="rounded-xl font-bold h-9">
            <Pencil className="h-3.5 w-3.5 mr-2" />
            Edit Profile
          </Button>
          <Button
            variant="ghost"
            size="sm"
            className="rounded-xl font-bold h-9 text-destructive hover:bg-destructive/10"
            onClick={handleDelete}
          >
            <Trash2 className="h-3.5 w-3.5 mr-2" />
            Delete
          </Button>
        </div>
      </div>

      {/* Profile Hero */}
      <div className="bg-white rounded-[2rem] border border-border shadow-soft p-8 md:p-10 relative overflow-hidden">
        <div className="absolute top-0 right-0 w-64 h-64 bg-primary/5 rounded-bl-[200px] -z-10" />
        <div className="flex flex-col md:flex-row gap-8 items-start">
          <div className="w-24 h-24 rounded-3xl bg-primary flex items-center justify-center text-white text-4xl font-black shadow-xl shadow-primary/20 shrink-0">
            {profile.name.charAt(0)}
          </div>
          <div className="flex-1">
            <div className="flex items-center gap-3 mb-2">
              <h1 className="text-2xl sm:text-display text-ink">{profile.name}</h1>
            </div>
            <div className="flex flex-wrap items-center gap-6 mt-4">
              {profile.whatsapp && (
                <div className="flex items-center gap-2 text-muted-foreground font-semibold">
                  <MessageSquare className="w-4 h-4 text-emerald-700" />
                  {profile.whatsapp}
                </div>
              )}
              <div className="flex items-center gap-2 text-muted-foreground font-semibold">
                <CalendarDays className="w-4 h-4 text-primary" />
                Joined {format(new Date(profile.createdAt), "dd MMMM yyyy")}
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Batches List */}
      <div className="space-y-6">
        <div className="flex items-center justify-between px-2">
          <h2 className="text-xl sm:text-title text-ink flex items-center gap-3">
            <Plane className="w-6 h-6 text-primary" />
            History & Batches
          </h2>
          <Button className="rounded-xl font-bold h-10 px-5 shadow-lg shadow-primary/20">
            <Plus className="w-4 h-4 mr-2" />
            Create New Batch
          </Button>
        </div>

        <div className="grid grid-cols-1 gap-4">
          {batches.length > 0 ? batches.map((batch) => (
            <Link key={batch.id} href={`/batch/${batchSeq(batch.batchCode)}`}>
              <div className="bg-white rounded-2xl border border-border p-5 flex flex-col md:flex-row md:items-center justify-between gap-4 hover:border-primary/20 hover:shadow-soft transition-all cursor-pointer group">
                <div className="flex items-center gap-5">
                  <div className={cn(
                    "w-12 h-12 rounded-xl flex items-center justify-center border",
                    statusColors[batch.status] || "bg-muted text-muted-foreground"
                  )}>
                    <Clock className="w-5 h-5" />
                  </div>
                  <div>
                    <h3 className="font-bold text-lg group-hover:text-primary transition-colors">{batch.batchName}</h3>
                    <div className="flex items-center gap-3 text-sm text-muted-foreground mt-0.5 font-medium">
                      <span>{format(new Date(batch.departureDate), "dd MMM")} - {format(new Date(batch.returnDate), "dd MMM yyyy")}</span>
                      <span>•</span>
                      <span>{batch.totalDays} Days</span>
                    </div>
                  </div>
                </div>
                <div className="flex items-center justify-between md:justify-end gap-6">
                  <Badge className={cn("rounded-lg font-bold text-[10px] uppercase tracking-wider px-3 py-1", statusColors[batch.status])}>
                    {batch.status}
                  </Badge>
                  <ChevronRight className="w-5 h-5 text-muted-foreground group-hover:text-primary group-hover:translate-x-1 transition-all" />
                </div>
              </div>
            </Link>
          )) : (
            <div className="bg-white border-2 border-dashed rounded-3xl p-20 text-center flex flex-col items-center gap-4">
              <Plane className="w-12 h-12 text-muted/20" />
              <p className="font-bold text-muted-foreground">No batches yet for this jastiper</p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
