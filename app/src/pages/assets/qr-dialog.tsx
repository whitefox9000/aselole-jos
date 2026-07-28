import { useEffect, useState } from 'react';
import { Download, Printer } from 'lucide-react';
import QRCode from 'qrcode';
import { Asset } from '@/lib/api-types';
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

import { assetScanUrl, escapeHtml } from './label-sheet';

export function QrDialog({
  open,
  onOpenChange,
  asset,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  asset?: Asset | null;
}) {
  const [dataUrl, setDataUrl] = useState('');

  useEffect(() => {
    if (!open || !asset) return;
    QRCode.toDataURL(assetScanUrl(asset.qr_token), {
      width: 640,
      margin: 1,
      errorCorrectionLevel: 'M',
    })
      .then(setDataUrl)
      .catch(() => setDataUrl(''));
  }, [open, asset]);

  const download = () => {
    if (!dataUrl || !asset) return;
    const link = document.createElement('a');
    link.href = dataUrl;
    // Asset codes contain slashes (KLM/ACC/01/VII/2026), which a file name
    // cannot hold.
    link.download = `${asset.asset_tag.replace(/[^A-Za-z0-9._-]+/g, '-')}-qr.png`;
    link.click();
  };

  const print = () => {
    if (!dataUrl || !asset) return;
    const win = window.open('', '_blank', 'width=420,height=560');
    if (!win) return;
    win.document.write(`
      <html>
        <head><title>${escapeHtml(asset.asset_tag)}</title></head>
        <body style="font-family:system-ui;text-align:center;padding:24px">
          <img src="${dataUrl}" style="width:260px;height:260px" />
          <div style="font-size:20px;font-weight:700;margin-top:8px">${escapeHtml(asset.asset_tag)}</div>
          <div style="font-size:14px">${escapeHtml(asset.name)}</div>
          <div style="font-size:12px;color:#666">${escapeHtml(asset.branch_name)}</div>
          <script>window.onload = function () { window.print(); }<\/script>
        </body>
      </html>
    `);
    win.document.close();
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-[380px]">
        <DialogHeader>
          <DialogTitle>Asset QR label</DialogTitle>
          <DialogDescription>
            Scanning it opens the full spec sheet — no sign in needed.
          </DialogDescription>
        </DialogHeader>

        <DialogBody className="flex flex-col items-center gap-3">
          {dataUrl ? (
            <img
              src={dataUrl}
              alt={`QR code for ${asset?.asset_tag}`}
              className="size-56 rounded-lg border border-border bg-white p-2"
            />
          ) : (
            <div className="size-56 animate-pulse rounded-lg bg-muted" />
          )}
          <div className="text-center">
            <div className="text-lg font-semibold text-mono">
              {asset?.asset_tag}
            </div>
            <div className="text-sm text-muted-foreground">{asset?.name}</div>
            <div className="text-xs text-muted-foreground">
              {asset?.branch_name}
            </div>
          </div>
          {asset && (
            <code className="w-full truncate rounded-md bg-muted px-2 py-1 text-center text-xs text-muted-foreground">
              {assetScanUrl(asset.qr_token)}
            </code>
          )}
        </DialogBody>

        <DialogFooter>
          <Button variant="outline" onClick={print} disabled={!dataUrl}>
            <Printer className="size-4" />
            Print
          </Button>
          <Button onClick={download} disabled={!dataUrl}>
            <Download className="size-4" />
            Download PNG
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
