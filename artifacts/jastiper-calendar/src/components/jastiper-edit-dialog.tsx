import { z } from "zod";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useEffect } from "react";
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import {
  JastiperUpdateStatus, Jastiper,
  useUpdateJastiper, getGetMonthlyStatsQueryKey, getGetWeeklyBreakdownQueryKey,
  getListJastipersQueryKey, getGetJastiperQueryKey,
} from "@workspace/api-client-react";
import { useQueryClient } from "@tanstack/react-query";
import { useToast } from "@/hooks/use-toast";
import { Loader2 } from "lucide-react";

const formSchema = z.object({
  name: z.string().min(1, "Nama wajib diisi"),
  destination: z.string().min(1, "Destinasi wajib diisi"),
  departureDate: z.string().min(1, "Tanggal berangkat wajib diisi"),
  purchaseDate: z.string().optional().nullable(),
  shippingDate: z.string().optional().nullable(),
  returnDate: z.string().optional().nullable(),
  trackingNumber: z.string().optional().nullable(),
  notes: z.string().optional().nullable(),
  status: z.nativeEnum(JastiperUpdateStatus).optional(),
  iPhoneModel: z.string().optional().nullable(),
});

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  jastiper: Jastiper | null;
}

export function JastiperEditDialog({ open, onOpenChange, jastiper }: Props) {
  const { toast } = useToast();
  const queryClient = useQueryClient();

  const form = useForm<z.infer<typeof formSchema>>({
    resolver: zodResolver(formSchema),
    defaultValues: {
      name: "", destination: "", departureDate: "",
      purchaseDate: null, shippingDate: null, returnDate: null,
      trackingNumber: null, notes: null, status: "deal", iPhoneModel: null,
    },
  });

  useEffect(() => {
    if (open && jastiper) {
      form.reset({
        name: jastiper.name,
        destination: jastiper.destination,
        departureDate: String(jastiper.departureDate).substring(0, 10),
        purchaseDate: jastiper.purchaseDate ? String(jastiper.purchaseDate).substring(0, 10) : null,
        shippingDate: jastiper.shippingDate ? String(jastiper.shippingDate).substring(0, 10) : null,
        returnDate: jastiper.returnDate ? String(jastiper.returnDate).substring(0, 10) : null,
        trackingNumber: jastiper.trackingNumber ?? null,
        notes: jastiper.notes ?? null,
        status: jastiper.status as any,
        iPhoneModel: jastiper.iPhoneModel ?? null,
      });
    }
  }, [open, jastiper, form]);

  const updateMutation = useUpdateJastiper();

  const onSubmit = (values: z.infer<typeof formSchema>) => {
    if (!jastiper) return;
    updateMutation.mutate({ id: jastiper.id, data: values }, {
      onSuccess: () => {
        toast({ title: "Jastiper berhasil diperbarui" });
        queryClient.invalidateQueries({ queryKey: getGetMonthlyStatsQueryKey() });
        queryClient.invalidateQueries({ queryKey: getGetWeeklyBreakdownQueryKey() });
        queryClient.invalidateQueries({ queryKey: getListJastipersQueryKey() });
        queryClient.invalidateQueries({ queryKey: getGetJastiperQueryKey(jastiper.id) });
        onOpenChange(false);
      },
      onError: () => {
        toast({ title: "Gagal memperbarui", variant: "destructive" });
      },
    });
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-[520px] gap-0 p-0 overflow-hidden">
        <DialogHeader className="px-6 pt-6 pb-4 border-b bg-muted/30">
          <DialogTitle className="text-base font-semibold">Edit Jastiper</DialogTitle>
          <DialogDescription className="text-xs mt-0.5">
            Perbarui informasi jastiper di bawah ini.
          </DialogDescription>
        </DialogHeader>

        <Form {...form}>
          <form onSubmit={form.handleSubmit(onSubmit)}>
            <div className="px-6 py-5 space-y-4">
              <div className="grid grid-cols-2 gap-3">
                <FormField control={form.control} name="name" render={({ field }) => (
                  <FormItem>
                    <FormLabel className="text-xs font-semibold">Nama</FormLabel>
                    <FormControl>
                      <Input placeholder="Budi" className="h-9 text-sm" {...field} value={field.value || ""} />
                    </FormControl>
                    <FormMessage className="text-xs" />
                  </FormItem>
                )} />
                <FormField control={form.control} name="destination" render={({ field }) => (
                  <FormItem>
                    <FormLabel className="text-xs font-semibold">Destinasi</FormLabel>
                    <FormControl>
                      <Input placeholder="Singapura" className="h-9 text-sm" {...field} value={field.value || ""} />
                    </FormControl>
                    <FormMessage className="text-xs" />
                  </FormItem>
                )} />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <FormField control={form.control} name="departureDate" render={({ field }) => (
                  <FormItem>
                    <FormLabel className="text-xs font-semibold">Tgl Berangkat</FormLabel>
                    <FormControl>
                      <Input type="date" className="h-9 text-sm" {...field} value={field.value || ""} />
                    </FormControl>
                    <FormMessage className="text-xs" />
                  </FormItem>
                )} />
                <FormField control={form.control} name="returnDate" render={({ field }) => (
                  <FormItem>
                    <FormLabel className="text-xs font-semibold">Tgl Balik</FormLabel>
                    <FormControl>
                      <Input type="date" className="h-9 text-sm" {...field} value={field.value || ""} />
                    </FormControl>
                    <FormMessage className="text-xs" />
                  </FormItem>
                )} />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <FormField control={form.control} name="purchaseDate" render={({ field }) => (
                  <FormItem>
                    <FormLabel className="text-xs font-semibold">Tgl Beli HP</FormLabel>
                    <FormControl>
                      <Input type="date" className="h-9 text-sm" {...field} value={field.value || ""} />
                    </FormControl>
                    <FormMessage className="text-xs" />
                  </FormItem>
                )} />
                <FormField control={form.control} name="shippingDate" render={({ field }) => (
                  <FormItem>
                    <FormLabel className="text-xs font-semibold">Tgl Kirim</FormLabel>
                    <FormControl>
                      <Input type="date" className="h-9 text-sm" {...field} value={field.value || ""} />
                    </FormControl>
                    <FormMessage className="text-xs" />
                  </FormItem>
                )} />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <FormField control={form.control} name="iPhoneModel" render={({ field }) => (
                  <FormItem>
                    <FormLabel className="text-xs font-semibold">Model iPhone</FormLabel>
                    <FormControl>
                      <Input placeholder="iPhone 15 Pro" className="h-9 text-sm" {...field} value={field.value || ""} />
                    </FormControl>
                    <FormMessage className="text-xs" />
                  </FormItem>
                )} />
                <FormField control={form.control} name="status" render={({ field }) => (
                  <FormItem>
                    <FormLabel className="text-xs font-semibold">Status</FormLabel>
                    <Select onValueChange={field.onChange} value={field.value || "deal"}>
                      <FormControl>
                        <SelectTrigger className="h-9 text-sm">
                          <SelectValue placeholder="Status" />
                        </SelectTrigger>
                      </FormControl>
                      <SelectContent>
                        <SelectItem value="deal">Deal</SelectItem>
                        <SelectItem value="berangkat">Berangkat</SelectItem>
                        <SelectItem value="beli">Beli HP</SelectItem>
                        <SelectItem value="kirim">Kirim</SelectItem>
                        <SelectItem value="selesai">Selesai</SelectItem>
                      </SelectContent>
                    </Select>
                    <FormMessage className="text-xs" />
                  </FormItem>
                )} />
              </div>

              <FormField control={form.control} name="trackingNumber" render={({ field }) => (
                <FormItem>
                  <FormLabel className="text-xs font-semibold">Nomor Resi (opsional)</FormLabel>
                  <FormControl>
                    <Input placeholder="Resi / AWB" className="h-9 text-sm font-mono" {...field} value={field.value || ""} />
                  </FormControl>
                  <FormMessage className="text-xs" />
                </FormItem>
              )} />

              <FormField control={form.control} name="notes" render={({ field }) => (
                <FormItem>
                  <FormLabel className="text-xs font-semibold">Catatan (opsional)</FormLabel>
                  <FormControl>
                    <Textarea
                      placeholder="Catatan tambahan..."
                      className="resize-none text-sm min-h-[72px]"
                      {...field}
                      value={field.value || ""}
                    />
                  </FormControl>
                  <FormMessage className="text-xs" />
                </FormItem>
              )} />
            </div>

            <DialogFooter className="px-6 py-4 border-t bg-muted/20 gap-2">
              <Button type="button" variant="outline" size="sm" onClick={() => onOpenChange(false)}>
                Batal
              </Button>
              <Button type="submit" size="sm" disabled={updateMutation.isPending} data-testid="button-submit-edit">
                {updateMutation.isPending && <Loader2 className="mr-2 h-3.5 w-3.5 animate-spin" />}
                Simpan Perubahan
              </Button>
            </DialogFooter>
          </form>
        </Form>
      </DialogContent>
    </Dialog>
  );
}
