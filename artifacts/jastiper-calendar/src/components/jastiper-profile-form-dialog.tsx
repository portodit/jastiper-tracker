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
import { useCreateProfile } from "@/hooks/use-api";
import { useToast } from "@/hooks/use-toast";
import { Loader2 } from "lucide-react";
import { useLocation } from "wouter";

const formSchema = z.object({
  name: z.string().min(1, "Nama wajib diisi"),
  whatsapp: z.string().optional().nullable(),
  threadsUsername: z.string().optional().nullable(),
});

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export function JastiperProfileFormDialog({ open, onOpenChange }: Props) {
  const { toast } = useToast();
  const [, setLocation] = useLocation();

  const form = useForm<z.infer<typeof formSchema>>({
    resolver: zodResolver(formSchema),
    defaultValues: {
      name: "",
      whatsapp: "",
      threadsUsername: "",
    },
  });

  useEffect(() => {
    if (open) {
      form.reset({
        name: "",
        whatsapp: "",
        threadsUsername: "",
      });
    }
  }, [open, form]);

  const createMutation = useCreateProfile();

  const onSubmit = (values: z.infer<typeof formSchema>) => {
    createMutation.mutate({
      name: values.name,
      whatsapp: values.whatsapp || undefined,
      threadsUsername: values.threadsUsername || undefined
    }, {
      onSuccess: (data) => {
        toast({ title: "Jastiper profile berhasil ditambahkan" });
        onOpenChange(false);
        if (data?.id) {
          setLocation(`/jastiper/${data.id}`);
        }
      },
      onError: () => toast({ title: "Gagal menyimpan profile", variant: "destructive" }),
    });
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-[425px] gap-0 p-0 overflow-hidden">
        <DialogHeader className="px-6 pt-6 pb-4 border-b bg-muted/30">
          <DialogTitle className="text-base font-semibold">
            Tambah Jastiper Partner
          </DialogTitle>
          <DialogDescription className="text-xs mt-0.5">
            Buat profil partner jastiper baru untuk mengelola batch pengiriman.
          </DialogDescription>
        </DialogHeader>

        <Form {...form}>
          <form onSubmit={form.handleSubmit(onSubmit)}>
            <div className="px-6 py-5 space-y-4">
              <FormField control={form.control} name="name" render={({ field }) => (
                <FormItem>
                  <FormLabel className="text-xs font-semibold">Nama Partner</FormLabel>
                  <FormControl>
                    <Input placeholder="Nama Lengkap" className="h-9 text-sm" {...field} value={field.value || ""} />
                  </FormControl>
                  <FormMessage className="text-xs" />
                </FormItem>
              )} />
              
              <FormField control={form.control} name="whatsapp" render={({ field }) => (
                <FormItem>
                  <FormLabel className="text-xs font-semibold">Nomor WhatsApp (opsional)</FormLabel>
                  <FormControl>
                    <Input placeholder="08123456789" className="h-9 text-sm" {...field} value={field.value || ""} />
                  </FormControl>
                  <FormMessage className="text-xs" />
                </FormItem>
              )} />

              <FormField control={form.control} name="threadsUsername" render={({ field }) => (
                <FormItem>
                  <FormLabel className="text-xs font-semibold">Username Thread (opsional)</FormLabel>
                  <FormControl>
                    <Input placeholder="username thread" className="h-9 text-sm" {...field} value={field.value || ""} />
                  </FormControl>
                  <FormMessage className="text-xs" />
                </FormItem>
              )} />
            </div>

            <DialogFooter className="px-6 py-4 border-t bg-muted/20 gap-2">
              <Button type="button" variant="outline" size="sm" onClick={() => onOpenChange(false)}>
                Batal
              </Button>
              <Button type="submit" size="sm" disabled={createMutation.isPending}>
                {createMutation.isPending && <Loader2 className="mr-2 h-3.5 w-3.5 animate-spin" />}
                Simpan Profile
              </Button>
            </DialogFooter>
          </form>
        </Form>
      </DialogContent>
    </Dialog>
  );
}
