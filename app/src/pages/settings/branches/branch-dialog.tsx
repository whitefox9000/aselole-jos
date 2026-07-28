import { useEffect, useRef, useState } from 'react';
import { zodResolver } from '@hookform/resolvers/zod';
import { useQuery } from '@tanstack/react-query';
import { Hash, ImageIcon, Share2, Upload } from 'lucide-react';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { api, apiAsset, unwrap, uploadImage } from '@/lib/api';
import { AssetCodeTokens, Branch } from '@/lib/api-types';
import {
  DEFAULT_ASSET_CODE_FORMAT,
  previewAssetCode,
} from '@/lib/asset-code';
import { notifyError } from '@/lib/notify';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogBody,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from '@/components/ui/form';
import { Input } from '@/components/ui/input';
import { Separator } from '@/components/ui/separator';
import { Textarea } from '@/components/ui/textarea';

const schema = z.object({
  code: z.string().min(1, 'Branch code is required'),
  phone: z.string().optional(),
  name: z.string().min(1, 'Property name is required'),
  logo_path: z.string().optional(),
  address: z.string().optional(),
  maps_link: z.string().optional(),
  website: z.string().optional(),
  primary_color: z.string().min(4, 'Pick a colour'),
  secondary_color: z.string().min(4, 'Pick a colour'),
  instagram_url: z.string().optional(),
  facebook_url: z.string().optional(),
  threads_url: z.string().optional(),
  tiktok_url: z.string().optional(),
  linkedin_url: z.string().optional(),
  asset_code_format: z.string().optional(),
});

export type BranchFormValues = z.infer<typeof schema>;

const emptyValues: BranchFormValues = {
  code: '',
  phone: '',
  name: '',
  logo_path: '',
  address: '',
  maps_link: '',
  website: '',
  primary_color: '#00D284',
  secondary_color: '#1E293B',
  instagram_url: '',
  facebook_url: '',
  threads_url: '',
  tiktok_url: '',
  linkedin_url: '',
  asset_code_format: '',
};

/** Colour swatch + hex input pair, as in the property form mockup. */
function ColorField({
  value,
  onChange,
}: {
  value: string;
  onChange: (value: string) => void;
}) {
  return (
    <div className="flex items-center gap-2">
      <label className="relative size-9 shrink-0 cursor-pointer overflow-hidden rounded-md border border-border">
        <span
          className="block size-full"
          style={{ backgroundColor: value || '#ffffff' }}
        />
        <input
          type="color"
          value={value || '#000000'}
          onChange={(event) => onChange(event.target.value)}
          className="absolute inset-0 cursor-pointer opacity-0"
        />
      </label>
      <Input
        value={value}
        onChange={(event) => onChange(event.target.value)}
        placeholder="#00D284"
      />
    </div>
  );
}

export function BranchDialog({
  open,
  onOpenChange,
  branch,
  onSubmit,
  saving,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  branch?: Branch | null;
  onSubmit: (values: BranchFormValues) => void;
  saving: boolean;
}) {
  const fileRef = useRef<HTMLInputElement>(null);
  const [uploading, setUploading] = useState(false);

  const form = useForm<BranchFormValues>({
    resolver: zodResolver(schema),
    defaultValues: emptyValues,
  });

  useEffect(() => {
    if (!open) return;
    form.reset(
      branch
        ? {
            code: branch.code,
            phone: branch.phone ?? '',
            name: branch.name,
            logo_path: branch.logo_path ?? '',
            address: branch.address ?? '',
            maps_link: branch.maps_link ?? '',
            website: branch.website ?? '',
            primary_color: branch.primary_color,
            secondary_color: branch.secondary_color,
            instagram_url: branch.instagram_url ?? '',
            facebook_url: branch.facebook_url ?? '',
            threads_url: branch.threads_url ?? '',
            tiktok_url: branch.tiktok_url ?? '',
            linkedin_url: branch.linkedin_url ?? '',
            asset_code_format: branch.asset_code_format ?? '',
          }
        : emptyValues,
    );
  }, [open, branch, form]);

  const logoPath = form.watch('logo_path');
  const codeFormat = form.watch('asset_code_format') ?? '';
  const branchCode = form.watch('code');

  const { data: tokenHelp } = useQuery({
    queryKey: ['branches', 'asset-code-tokens'],
    queryFn: () =>
      api
        .get<{ data: AssetCodeTokens }>('/branches/asset-code-tokens')
        .then(unwrap),
    staleTime: Infinity,
  });

  const handleUpload = async (file?: File) => {
    if (!file) return;
    try {
      setUploading(true);
      form.setValue('logo_path', await uploadImage(file), {
        shouldDirty: true,
      });
    } catch (error) {
      notifyError(error, 'The logo could not be uploaded');
    } finally {
      setUploading(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-[640px]">
        <DialogHeader>
          <DialogTitle>
            {branch ? 'Edit Property Branch' : 'Add New Property Branch'}
          </DialogTitle>
          <DialogDescription>
            Units are used across assets and the QR label header.
          </DialogDescription>
        </DialogHeader>

        <Form {...form}>
          <form onSubmit={form.handleSubmit(onSubmit)}>
            <DialogBody className="max-h-[70vh] space-y-5 overflow-y-auto">
              <div className="grid gap-5 md:grid-cols-2">
                <FormField
                  control={form.control}
                  name="code"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel className="text-xs uppercase tracking-wide">
                        Branch code
                      </FormLabel>
                      <FormControl>
                        <Input placeholder="AWSB" {...field} />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
                <FormField
                  control={form.control}
                  name="phone"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel className="text-xs uppercase tracking-wide">
                        Phone
                      </FormLabel>
                      <FormControl>
                        <Input placeholder="+62 ..." {...field} />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
              </div>

              <FormField
                control={form.control}
                name="name"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel className="text-xs uppercase tracking-wide">
                      Property name
                    </FormLabel>
                    <FormControl>
                      <Input placeholder="Property name" {...field} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />

              <div className="space-y-2">
                <FormLabel className="text-xs uppercase tracking-wide">
                  Property logo image
                </FormLabel>
                <div className="flex items-center gap-3 rounded-lg border border-border p-3">
                  <span className="flex size-12 shrink-0 items-center justify-center overflow-hidden rounded-md bg-muted">
                    {logoPath ? (
                      <img
                        src={apiAsset(logoPath)}
                        alt="Property logo"
                        className="size-full object-contain"
                      />
                    ) : (
                      <ImageIcon className="size-5 text-muted-foreground" />
                    )}
                  </span>
                  <div className="flex grow flex-col gap-2">
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      className="w-fit"
                      disabled={uploading}
                      onClick={() => fileRef.current?.click()}
                    >
                      <Upload className="size-4" />
                      {uploading ? 'Uploading…' : 'Upload image file'}
                    </Button>
                    <Input
                      readOnly
                      value={logoPath || ''}
                      placeholder="No file selected"
                    />
                  </div>
                  <input
                    ref={fileRef}
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={(event) => handleUpload(event.target.files?.[0])}
                  />
                </div>
              </div>

              <div className="grid gap-5 md:grid-cols-2">
                <FormField
                  control={form.control}
                  name="address"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel className="text-xs uppercase tracking-wide">
                        Full property address
                      </FormLabel>
                      <FormControl>
                        <Textarea rows={3} {...field} />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
                <FormField
                  control={form.control}
                  name="maps_link"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel className="text-xs uppercase tracking-wide">
                        Google maps link
                      </FormLabel>
                      <FormControl>
                        <Textarea rows={3} {...field} />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
              </div>

              <div className="grid gap-5 md:grid-cols-3">
                <FormField
                  control={form.control}
                  name="website"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel className="text-xs uppercase tracking-wide">
                        Official website
                      </FormLabel>
                      <FormControl>
                        <Input placeholder="https://" {...field} />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
                <FormField
                  control={form.control}
                  name="primary_color"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel className="text-xs uppercase tracking-wide">
                        Primary color
                      </FormLabel>
                      <FormControl>
                        <ColorField
                          value={field.value}
                          onChange={field.onChange}
                        />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
                <FormField
                  control={form.control}
                  name="secondary_color"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel className="text-xs uppercase tracking-wide">
                        Secondary color
                      </FormLabel>
                      <FormControl>
                        <ColorField
                          value={field.value}
                          onChange={field.onChange}
                        />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
              </div>

              <Separator />

              <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wide text-mono">
                <Hash className="size-3.5" />
                Asset code format
              </div>

              <FormField
                control={form.control}
                name="asset_code_format"
                render={({ field }) => (
                  <FormItem>
                    <FormControl>
                      <Input
                        placeholder={DEFAULT_ASSET_CODE_FORMAT}
                        className="font-mono"
                        {...field}
                      />
                    </FormControl>
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-1 pt-1 text-xs text-muted-foreground">
                      {codeFormat.trim() ? (
                        <>
                          <span>Next code looks like</span>
                          <span className="rounded bg-muted px-1.5 py-0.5 font-mono font-medium text-mono">
                            {previewAssetCode(codeFormat, branchCode)}
                          </span>
                        </>
                      ) : (
                        <span>
                          Leave empty to keep the category-prefix codes
                          (PC-0001).
                        </span>
                      )}
                    </div>
                    <FormMessage />
                  </FormItem>
                )}
              />

              <div className="rounded-lg border border-border p-3">
                <div className="flex flex-wrap items-center gap-1.5">
                  {(tokenHelp?.tokens ?? []).map((item) => (
                    <button
                      key={item.token}
                      type="button"
                      title={`${item.label} — ${item.example}`}
                      onClick={() =>
                        form.setValue(
                          'asset_code_format',
                          `${codeFormat}${item.token}`,
                          { shouldDirty: true },
                        )
                      }
                      className="rounded border border-border bg-muted/50 px-1.5 py-0.5 font-mono text-xs text-muted-foreground transition-colors hover:border-primary hover:text-primary"
                    >
                      {item.token}
                    </button>
                  ))}
                </div>
                <p className="pt-2 text-xs text-muted-foreground">
                  Click a token to append it, then type the separators you want.
                  The running number counts per department within this unit and
                  never resets. A code is issued once and never changes.
                </p>
              </div>

              <Separator />

              <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wide text-mono">
                <Share2 className="size-3.5" />
                Social media links (optional)
              </div>

              <div className="grid gap-5 md:grid-cols-2">
                {(
                  [
                    ['instagram_url', 'Instagram URL'],
                    ['facebook_url', 'Facebook URL'],
                    ['threads_url', 'Threads URL'],
                    ['tiktok_url', 'TikTok URL'],
                    ['linkedin_url', 'LinkedIn URL'],
                  ] as const
                ).map(([name, label]) => (
                  <FormField
                    key={name}
                    control={form.control}
                    name={name}
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>{label}</FormLabel>
                        <FormControl>
                          <Input placeholder="https://" {...field} />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                ))}
              </div>
            </DialogBody>

            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => onOpenChange(false)}
              >
                Cancel
              </Button>
              <Button type="submit" disabled={saving}>
                {saving ? 'Saving…' : branch ? 'Save changes' : 'Add branch'}
              </Button>
            </DialogFooter>
          </form>
        </Form>
      </DialogContent>
    </Dialog>
  );
}
