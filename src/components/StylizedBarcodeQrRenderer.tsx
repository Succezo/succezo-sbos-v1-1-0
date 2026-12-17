import React, { useMemo } from 'react';
import QRCode from 'qrcode';
import {
  BarcodeQrCustomizationConfig,
  encodeCode128Bars,
  encodeEan13Bars,
} from '../utils/barcodeQrEngine';

interface StylizedBarcodeQrRendererProps {
  payloadValue: string;
  linearValue?: string;
  config: BarcodeQrCustomizationConfig;
  sizePx?: number;
  className?: string;
  testId?: string;
}

function isFinderModule(row: number, col: number, count: number): boolean {
  const inTopLeft = row < 7 && col < 7;
  const inTopRight = row < 7 && col >= count - 7;
  const inBottomLeft = row >= count - 7 && col < 7;
  return inTopLeft || inTopRight || inBottomLeft;
}

export const StylizedBarcodeQrRenderer: React.FC<StylizedBarcodeQrRendererProps> = ({
  payloadValue,
  linearValue,
  config,
  sizePx = 200,
  className = '',
  testId = 'stylized-barcode-qr-preview',
}) => {
  const effectiveEcc: 'M' | 'Q' | 'H' = config.logoDataUrl ? 'H' : config.eccLevel;

  const qrMatrix = useMemo(() => {
    try {
      const qr = QRCode.create(payloadValue || 'https://app.succezo.internal', {
        errorCorrectionLevel: effectiveEcc,
      });
      const size = qr.modules.size;
      const data = qr.modules.data;
      const cells: boolean[][] = [];
      for (let r = 0; r < size; r += 1) {
        const row: boolean[] = [];
        for (let c = 0; c < size; c += 1) {
          row.push(Boolean(data[r * size + c]));
        }
        cells.push(row);
      }
      return { size, cells };
    } catch {
      return { size: 21, cells: [] as boolean[][] };
    }
  }, [payloadValue, effectiveEcc]);

  const linearEncoding = useMemo(() => {
    const codeText = (linearValue || payloadValue || 'SKU-001').trim();
    if (config.symbology === 'ean13') return encodeEan13Bars(codeText);
    return encodeCode128Bars(codeText);
  }, [linearValue, payloadValue, config.symbology]);

  const showQr = config.symbology === 'qr' || config.symbology === 'combo_qr_barcode';
  const showLinear =
    config.symbology === 'code128' ||
    config.symbology === 'ean13' ||
    config.symbology === 'combo_qr_barcode';

  const qrViewSize = qrMatrix.size + 4; // 2-module quiet zone each side
  const finderOriginCoords = useMemo(() => {
    const n = qrMatrix.size;
    if (n < 14) return [];
    return [
      { r: 0, c: 0 },
      { r: 0, c: n - 7 },
      { r: n - 7, c: 0 },
    ];
  }, [qrMatrix.size]);

  const logoPct = Math.min(32, Math.max(12, config.logoScalePct || 22));
  const logoViewUnits = (qrMatrix.size * logoPct) / 100;
  const logoOffset = 2 + (qrMatrix.size - logoViewUnits) / 2;

  const framePaddingClass =
    config.frameStyle === 'none'
      ? 'p-2'
      : config.frameStyle === 'receipt_strip'
      ? 'px-4 py-3'
      : 'p-5';

  return (
    <div
      data-testid={testId}
      style={{
        backgroundColor: config.bgColorHex || '#ffffff',
        borderColor: config.frameStyle === 'none' ? 'transparent' : config.accentHex,
      }}
      className={`rounded-xl border transition-colors flex flex-col items-center text-center gap-3 ${framePaddingClass} ${className}`}
    >
      {config.frameStyle !== 'none' && (
        <div className="w-full space-y-0.5">
          <div
            className="h-1 w-full rounded-full mb-2"
            style={{ backgroundColor: config.accentHex }}
          />
          <div
            className="text-[10px] font-mono uppercase tracking-[0.18em] font-bold truncate"
            style={{ color: config.accentHex }}
          >
            {config.frameTitle || 'VERIFIED BRAND TAG'}
          </div>
          {config.frameStyle === 'shelf_tag' && config.frameSubtitle && (
            <div className="text-[10px] text-neutral-500 truncate">{config.frameSubtitle}</div>
          )}
        </div>
      )}

      {showQr && (
        <svg
          data-testid="stylized-qr-svg"
          width={sizePx}
          height={sizePx}
          viewBox={`0 0 ${qrViewSize} ${qrViewSize}`}
          xmlns="http://www.w3.org/2000/svg"
          className="shrink-0"
        >
          <rect x={0} y={0} width={qrViewSize} height={qrViewSize} fill={config.bgColorHex || '#ffffff'} />

          {/* Data Modules (excluding 3 finder patterns + logo cutout center) */}
          {qrMatrix.cells.map((row, r) =>
            row.map((dark, c) => {
              if (!dark || isFinderModule(r, c, qrMatrix.size)) return null;
              if (config.logoDataUrl) {
                const centerMin = (qrMatrix.size - logoViewUnits) / 2 - 0.6;
                const centerMax = (qrMatrix.size + logoViewUnits) / 2 + 0.6;
                if (r >= centerMin && r <= centerMax && c >= centerMin && c <= centerMax) {
                  return null;
                }
              }
              const x = c + 2;
              const y = r + 2;
              if (config.moduleStyle === 'dots') {
                return (
                  <circle
                    key={`${r}-${c}`}
                    cx={x + 0.5}
                    cy={y + 0.5}
                    r={0.42}
                    fill={config.fgColorHex || '#0f172a'}
                  />
                );
              }
              const rx = config.moduleStyle === 'rounded' ? 0.28 : 0;
              return (
                <rect
                  key={`${r}-${c}`}
                  x={x + 0.04}
                  y={y + 0.04}
                  width={0.92}
                  height={0.92}
                  rx={rx}
                  ry={rx}
                  fill={config.fgColorHex || '#0f172a'}
                />
              );
            })
          )}

          {/* Stylized 3 Finder Eyes */}
          {finderOriginCoords.map(({ r, c }) => {
            const x = c + 2;
            const y = r + 2;
            const outerRx = config.eyeStyle === 'pill' ? 2.1 : config.eyeStyle === 'rounded' ? 1.2 : 0;
            const innerRx = config.eyeStyle === 'pill' ? 1.1 : config.eyeStyle === 'rounded' ? 0.65 : 0;
            return (
              <g key={`eye-${r}-${c}`}>
                <rect
                  x={x + 0.5}
                  y={y + 0.5}
                  width={6}
                  height={6}
                  rx={outerRx}
                  ry={outerRx}
                  fill="none"
                  stroke={config.accentHex || config.fgColorHex}
                  strokeWidth={1}
                />
                <rect
                  x={x + 2}
                  y={y + 2}
                  width={3}
                  height={3}
                  rx={innerRx}
                  ry={innerRx}
                  fill={config.fgColorHex || '#0f172a'}
                />
              </g>
            );
          })}

          {/* Center Custom Image / Brand Logo Overlay */}
          {config.logoDataUrl && (
            <g>
              <rect
                x={logoOffset - 0.55}
                y={logoOffset - 0.55}
                width={logoViewUnits + 1.1}
                height={logoViewUnits + 1.1}
                rx={
                  config.logoShape === 'circle'
                    ? (logoViewUnits + 1.1) / 2
                    : config.logoShape === 'rounded'
                    ? 1.2
                    : 0
                }
                fill={config.bgColorHex || '#ffffff'}
                stroke={config.accentHex || '#d97706'}
                strokeWidth={0.3}
              />
              <image
                href={config.logoDataUrl}
                x={logoOffset}
                y={logoOffset}
                width={logoViewUnits}
                height={logoViewUnits}
                preserveAspectRatio="xMidYMid slice"
              />
            </g>
          )}
        </svg>
      )}

      {showLinear && linearEncoding.valid && (
        <div className="w-full max-w-[290px] flex flex-col items-center gap-1">
          <svg
            data-testid="stylized-linear-barcode-svg"
            width="100%"
            height={config.barcodeHeightPx || 64}
            viewBox={`0 0 ${linearEncoding.modules.length + 16} ${config.barcodeHeightPx || 64}`}
            preserveAspectRatio="none"
            xmlns="http://www.w3.org/2000/svg"
          >
            <rect
              x={0}
              y={0}
              width={linearEncoding.modules.length + 16}
              height={config.barcodeHeightPx || 64}
              fill={config.bgColorHex || '#ffffff'}
            />
            {linearEncoding.modules.split('').map((bit, idx) =>
              bit === '1' ? (
                <rect
                  key={idx}
                  x={idx + 8}
                  y={2}
                  width={1.04}
                  height={(config.barcodeHeightPx || 64) - 4}
                  fill={config.fgColorHex || '#0f172a'}
                />
              ) : null
            )}
          </svg>
          {config.showHumanReadableText && (
            <div
              className="text-[11px] font-mono tabular-nums tracking-[0.2em] font-semibold"
              style={{ color: config.fgColorHex || '#0f172a' }}
            >
              {linearEncoding.symbology.toUpperCase()} · {linearEncoding.normalizedValue}
            </div>
          )}
        </div>
      )}
    </div>
  );
};

export async function exportContainerSvgAsFile(params: {
  containerEl: HTMLElement | null;
  format: 'svg' | 'png';
  filenameBase: string;
  bgColorHex?: string;
}): Promise<boolean> {
  const { containerEl, format, filenameBase, bgColorHex = '#ffffff' } = params;
  if (!containerEl) return false;
  const svg = containerEl.querySelector('svg');
  if (!svg) return false;

  const serialized = new XMLSerializer().serializeToString(svg);
  if (format === 'svg') {
    const blob = new Blob([serialized], { type: 'image/svg+xml;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${filenameBase}.svg`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    return true;
  }

  const svgBlob = new Blob([serialized], { type: 'image/svg+xml;charset=utf-8' });
  const svgUrl = URL.createObjectURL(svgBlob);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = reject;
      el.src = svgUrl;
    });

    const scale = 3;
    const width = Math.max(600, (svg.clientWidth || 240) * scale);
    const height = Math.max(600, (svg.clientHeight || 240) * scale);
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) return false;

    ctx.fillStyle = bgColorHex;
    ctx.fillRect(0, 0, width, height);
    ctx.drawImage(img, 0, 0, width, height);

    const pngUrl = canvas.toDataURL('image/png');
    const a = document.createElement('a');
    a.href = pngUrl;
    a.download = `${filenameBase}.png`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    return true;
  } finally {
    URL.revokeObjectURL(svgUrl);
  }
}
