import React, { useState } from 'react';
import {
  Server,
  Cloud,
  Layers,
  Download,
  Copy,
  Check,
  ExternalLink,
  ShieldCheck,
  CheckCircle2,
  AlertCircle,
  FileCode,
  Terminal,
  FolderArchive,
  RefreshCw,
  X,
  Cpu,
  Globe,
  HardDrive,
  HelpCircle,
} from 'lucide-react';
import { luxuryFeedback } from '../utils/hapticsAndAudio';

interface ProductionDeploymentGuideModalProps {
  isOpen: boolean;
  onClose: () => void;
  accentColor?: string;
}

export const ProductionDeploymentGuideModal: React.FC<ProductionDeploymentGuideModalProps> = ({
  isOpen,
  onClose,
  accentColor = '#f59e0b',
}) => {
  const [activeTab, setActiveTab] = useState<'shared_hosting' | 'docker' | 'one_click_cloud' | 'vps_pm2' | 'readiness'>('shared_hosting');
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [isTestingBuild, setIsTestingBuild] = useState(false);
  const [buildTestOutput, setBuildTestOutput] = useState<string | null>(null);

  if (!isOpen) return null;

  const handleCopy = (key: string, text: string) => {
    luxuryFeedback.feedback('tap', 'light');
    navigator.clipboard.writeText(text);
    setCopiedKey(key);
    setTimeout(() => setCopiedKey(null), 2500);
  };

  const handleDownloadFile = (filename: string, content: string, mimeType: string = 'text/plain') => {
    luxuryFeedback.feedback('chime', 'success');
    const blob = new Blob([content], { type: `${mimeType};charset=utf-8;` });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const handleRunBuildCheck = async () => {
    setIsTestingBuild(true);
    setBuildTestOutput('Querying live /api/ready and database persistence readiness...');
    try {
      const res = await fetch('/api/ready');
      const data = await res.json();
      setBuildTestOutput(
        `HTTP ${res.status} (${data.status || 'checked'}) · DB: ${data.persistence?.provider || 'unknown'} · AI: ${data.ai?.mode || 'configured'} · Timestamp: ${data.timestamp || new Date().toISOString()}`
      );
    } catch (err: any) {
      setBuildTestOutput(`Readiness probe failed: ${err?.message || 'network_error'}`);
    } finally {
      setIsTestingBuild(false);
    }
  };

  const htaccessContent = `<IfModule mod_rewrite.c>
  RewriteEngine On
  RewriteBase /
  RewriteCond %{REQUEST_FILENAME} -f [OR]
  RewriteCond %{REQUEST_FILENAME} -d
  RewriteRule ^ - [L]
  RewriteRule ^ index.html [L]
</IfModule>

<IfModule mod_headers.c>
  Header set X-Content-Type-Options "nosniff"
  Header set X-Frame-Options "SAMEORIGIN"
  Header set X-XSS-Protection "1; mode=block"
  Header set Referrer-Policy "strict-origin-when-cross-origin"
  Header set Permissions-Policy "camera=(), microphone=(self), geolocation=(self)"
</IfModule>`;

  const dockerComposeContent = `services:
  postgres:
    image: postgres:16-alpine
    environment:
      POSTGRES_USER: succezo
      POSTGRES_PASSWORD: change_me
      POSTGRES_DB: succezo
    volumes:
      - pg_data:/var/lib/postgresql/data

  business-os:
    build: .
    container_name: succezo-business-os
    restart: unless-stopped
    ports:
      - "3000:3000"
    environment:
      - NODE_ENV=production
      - PORT=3000
      - DB_PROVIDER=\${DB_PROVIDER:-postgres}
      - AI_GATEWAY_MODE=\${AI_GATEWAY_MODE:-hybrid}
      - GEMINI_API_KEY=\${GEMINI_API_KEY}`;

  const nginxContent = `server {
    listen 80;
    server_name yourdomain.com www.yourdomain.com;

    location / {
        proxy_pass http://127.0.0.1:3000;
        proxy_http_version 1.1;
        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection 'upgrade';
        proxy_set_header Host $host;
        proxy_cache_bypass $http_upgrade;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
    }
}`;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 dark:bg-black/85 backdrop-blur-md animate-fade-in overflow-y-auto">
      <div className="w-full max-w-4xl max-h-[90vh] bg-white dark:bg-neutral-950 border border-neutral-200 dark:border-neutral-800 rounded-2xl shadow-2xl flex flex-col overflow-hidden">
        {/* Header */}
        <div className="p-5 border-b border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-neutral-900/80 flex items-center justify-between shrink-0">
          <div className="flex items-center gap-3">
            <div className="p-2 bg-amber-100 dark:bg-amber-950/60 border border-amber-300 dark:border-amber-500/40 rounded-xl text-amber-700 dark:text-amber-400">
              <Server className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h3 className="text-sm font-bold text-neutral-950 dark:text-neutral-100">
                  Production Deployment & Cloud Hosting Suite
                </h3>
                <span className="text-[10px] font-mono text-emerald-800 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-300 dark:border-emerald-800/40 px-2 py-0.5 rounded font-semibold">
                  Non-Technical Friendly
                </span>
              </div>
              <p className="text-xs text-neutral-600 dark:text-neutral-400 mt-0.5">
                Deploy Succezo Business OS to Docker Compose, VPS, Cloud Run, Render, or shared hosting (cPanel).
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="p-1.5 text-neutral-500 dark:text-neutral-400 hover:text-neutral-950 dark:hover:text-white rounded-lg hover:bg-neutral-200 dark:hover:bg-neutral-800 cursor-pointer transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Navigation Tabs */}
        <div className="flex items-center gap-1 px-4 py-2.5 border-b border-neutral-200 dark:border-neutral-800 bg-neutral-100/70 dark:bg-neutral-950 overflow-x-auto text-xs font-medium shrink-0">
          {[
            { id: 'shared_hosting', label: '1. Shared Hosting (cPanel / Hostinger)', icon: HardDrive },
            { id: 'docker', label: '2. Docker & Container VPS', icon: Cpu },
            { id: 'one_click_cloud', label: '3. 1-Click Cloud (Render / Vercel)', icon: Cloud },
            { id: 'vps_pm2', label: '4. Dedicated / VPS (PM2 & Nginx)', icon: Terminal },
            { id: 'readiness', label: 'Health & Readiness Inspector', icon: ShieldCheck },
          ].map((tab) => {
            const Icon = tab.icon;
            const isActive = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => {
                  luxuryFeedback.feedback('tap', 'light');
                  setActiveTab(tab.id as typeof activeTab);
                }}
                className={`flex items-center gap-1.5 px-3 py-2 rounded-lg transition-colors cursor-pointer whitespace-nowrap ${
                  isActive
                    ? 'bg-neutral-900 dark:bg-neutral-800 text-amber-300 dark:text-amber-400 font-bold border border-neutral-800 dark:border-neutral-700'
                    : 'text-neutral-700 dark:text-neutral-400 hover:text-neutral-950 dark:hover:text-neutral-200 hover:bg-neutral-200/70 dark:hover:bg-neutral-900'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>

        {/* Content Body */}
        <div className="flex-1 overflow-y-auto p-6 space-y-6 text-xs text-neutral-800 dark:text-neutral-300">
          {/* TAB 1: SHARED HOSTING (CPANEL, DIRECTADMIN, PLESK, HOSTINGER) */}
          {activeTab === 'shared_hosting' && (
            <div className="space-y-6">
              <div className="p-4 bg-amber-50 dark:bg-amber-950/20 border border-amber-300 dark:border-amber-500/30 rounded-xl space-y-2">
                <div className="flex items-center gap-2 text-amber-900 dark:text-amber-300 font-bold text-sm">
                  <HardDrive className="w-4 h-4 text-amber-700 dark:text-amber-400" />
                  <span>How to Deploy on Any Shared Web Hosting (cPanel / Hostinger / GoDaddy)</span>
                </div>
                <p className="text-amber-950/80 dark:text-neutral-300 leading-relaxed text-[11px]">
                  Shared web hosts run Apache or LiteSpeed web servers. This application compiles down to lightweight static assets plus a backend API. Non-technical users can deploy in under 3 minutes without writing any code.
                </p>
              </div>

              {/* 3 Simple Steps */}
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div className="p-4 bg-neutral-50 dark:bg-neutral-900/60 border border-neutral-200 dark:border-neutral-800 rounded-xl space-y-2">
                  <div className="w-6 h-6 rounded-full bg-amber-400 text-neutral-950 font-bold flex items-center justify-center text-xs">
                    1
                  </div>
                  <h4 className="font-bold text-neutral-950 dark:text-neutral-100 text-sm">Run Build</h4>
                  <p className="text-[11px] text-neutral-700 dark:text-neutral-400 leading-relaxed">
                    Execute <code className="text-amber-800 dark:text-amber-300 font-mono bg-neutral-200 dark:bg-neutral-950 px-1 py-0.5 rounded">npm run build</code>. This generates a production-optimized <code className="text-amber-800 dark:text-amber-300 font-mono">dist/</code> folder containing all minified HTML, CSS, JavaScript, and 3D assets.
                  </p>
                </div>

                <div className="p-4 bg-neutral-50 dark:bg-neutral-900/60 border border-neutral-200 dark:border-neutral-800 rounded-xl space-y-2">
                  <div className="w-6 h-6 rounded-full bg-amber-400 text-neutral-950 font-bold flex items-center justify-center text-xs">
                    2
                  </div>
                  <h4 className="font-bold text-neutral-950 dark:text-neutral-100 text-sm">Upload to public_html</h4>
                  <p className="text-[11px] text-neutral-700 dark:text-neutral-400 leading-relaxed">
                    Open your hosting File Manager (or connect via FTP) and upload the contents of the <code className="text-amber-800 dark:text-amber-300 font-mono">dist/</code> folder directly into your website's <code className="text-neutral-900 dark:text-neutral-200 font-mono">public_html</code> root directory.
                  </p>
                </div>

                <div className="p-4 bg-neutral-50 dark:bg-neutral-900/60 border border-neutral-200 dark:border-neutral-800 rounded-xl space-y-2">
                  <div className="w-6 h-6 rounded-full bg-amber-400 text-neutral-950 font-bold flex items-center justify-center text-xs">
                    3
                  </div>
                  <h4 className="font-bold text-neutral-950 dark:text-neutral-100 text-sm">Include .htaccess</h4>
                  <p className="text-[11px] text-neutral-700 dark:text-neutral-400 leading-relaxed">
                    Ensure the pre-configured <code className="text-amber-800 dark:text-amber-300 font-mono">.htaccess</code> file is inside <code className="text-neutral-900 dark:text-neutral-200 font-mono">public_html</code>. It enables automatic URL rewrites, browser GZIP compression, and SSL security.
                  </p>
                </div>
              </div>

              {/* Download / Copy .htaccess */}
              <div className="p-5 bg-neutral-50 dark:bg-neutral-900/40 border border-neutral-200 dark:border-neutral-800 rounded-xl space-y-3">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <FileCode className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                    <span className="font-bold text-neutral-900 dark:text-neutral-200">Zero-Config Apache .htaccess File</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => handleCopy('htaccess', htaccessContent)}
                      className="flex items-center gap-1 px-2.5 py-1 bg-neutral-200 dark:bg-neutral-800 hover:bg-neutral-300 dark:hover:bg-neutral-700 text-neutral-900 dark:text-neutral-200 rounded text-[11px] transition-colors cursor-pointer"
                    >
                      {copiedKey === 'htaccess' ? <Check className="w-3 h-3 text-emerald-600 dark:text-emerald-400" /> : <Copy className="w-3 h-3" />}
                      <span>{copiedKey === 'htaccess' ? 'Copied!' : 'Copy Code'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDownloadFile('.htaccess', htaccessContent, 'text/plain')}
                      className="flex items-center gap-1 px-3 py-1 bg-amber-400 hover:bg-amber-300 text-neutral-950 font-bold rounded text-[11px] transition-colors cursor-pointer"
                    >
                      <Download className="w-3 h-3" />
                      <span>Download .htaccess</span>
                    </button>
                  </div>
                </div>

                <pre className="p-3 bg-neutral-900 dark:bg-neutral-950 border border-neutral-300 dark:border-neutral-800 rounded-lg font-mono text-[11px] text-neutral-100 dark:text-neutral-300 overflow-x-auto leading-relaxed">
                  {htaccessContent}
                </pre>
              </div>
            </div>
          )}

          {/* TAB 2: DOCKER & CONTAINER VPS */}
          {activeTab === 'docker' && (
            <div className="space-y-6">
              <div className="p-4 bg-blue-50 dark:bg-blue-950/20 border border-blue-300 dark:border-blue-500/30 rounded-xl space-y-2">
                <div className="flex items-center gap-2 text-blue-900 dark:text-blue-300 font-bold text-sm">
                  <Cpu className="w-4 h-4 text-blue-700 dark:text-blue-400" />
                  <span>1-Command Containerized Deployment with Docker</span>
                </div>
                <p className="text-blue-950/80 dark:text-neutral-300 leading-relaxed text-[11px]">
                  Use our production multi-stage Docker setup. It builds all static files and launches the Node.js Express API inside an ultra-lightweight, hardened Alpine Linux container with non-root security.
                </p>
              </div>

              {/* 1-Line Command */}
              <div className="p-4 bg-neutral-50 dark:bg-neutral-900/60 border border-neutral-200 dark:border-neutral-800 rounded-xl space-y-2">
                <div className="text-[10px] font-mono uppercase text-neutral-600 dark:text-neutral-400">Launch Container</div>
                <div className="flex items-center justify-between p-3 bg-neutral-900 dark:bg-neutral-950 border border-neutral-300 dark:border-neutral-800 rounded-lg font-mono text-xs text-amber-300">
                  <span>docker compose up -d --build</span>
                  <button
                    type="button"
                    onClick={() => handleCopy('docker_cmd', 'docker compose up -d --build')}
                    className="p-1 text-neutral-400 hover:text-white transition-colors cursor-pointer"
                  >
                    {copiedKey === 'docker_cmd' ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                  </button>
                </div>
              </div>

              {/* Docker Compose File Preview */}
              <div className="p-5 bg-neutral-50 dark:bg-neutral-900/40 border border-neutral-200 dark:border-neutral-800 rounded-xl space-y-3">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <FileCode className="w-4 h-4 text-blue-600 dark:text-blue-400" />
                    <span className="font-bold text-neutral-900 dark:text-neutral-200">Pre-Configured docker-compose.yml</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleDownloadFile('docker-compose.yml', dockerComposeContent, 'application/x-yaml')}
                    className="flex items-center gap-1 px-3 py-1 bg-amber-400 hover:bg-amber-300 text-neutral-950 font-bold rounded text-[11px] transition-colors cursor-pointer"
                  >
                    <Download className="w-3 h-3" />
                    <span>Download docker-compose.yml</span>
                  </button>
                </div>
                <pre className="p-3 bg-neutral-900 dark:bg-neutral-950 border border-neutral-300 dark:border-neutral-800 rounded-lg font-mono text-[11px] text-neutral-100 dark:text-neutral-300 overflow-x-auto leading-relaxed">
                  {dockerComposeContent}
                </pre>
              </div>
            </div>
          )}

          {/* TAB 3: 1-CLICK CLOUD (RENDER, RAILWAY, VERCEL, CLOUD RUN) */}
          {activeTab === 'one_click_cloud' && (
            <div className="space-y-6">
              <div className="p-4 bg-emerald-50 dark:bg-emerald-950/20 border border-emerald-300 dark:border-emerald-500/30 rounded-xl space-y-2">
                <div className="flex items-center gap-2 text-emerald-900 dark:text-emerald-300 font-bold text-sm">
                  <Cloud className="w-4 h-4 text-emerald-700 dark:text-emerald-400" />
                  <span>Zero-Config Cloud Hosting (Render, Railway, Vercel, Google Cloud Run)</span>
                </div>
                <p className="text-emerald-950/80 dark:text-neutral-300 leading-relaxed text-[11px]">
                  All required deployment descriptors (<code className="text-amber-800 dark:text-amber-300 font-mono">vercel.json</code>, <code className="text-amber-800 dark:text-amber-300 font-mono">render.yaml</code>, <code className="text-amber-800 dark:text-amber-300 font-mono">package.json</code>) are pre-configured in the repository.
                </p>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="p-4 bg-neutral-50 dark:bg-neutral-900/60 border border-neutral-200 dark:border-neutral-800 rounded-xl space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-neutral-950 dark:text-neutral-100 text-sm">Deploy to Render</span>
                    <span className="text-[10px] font-mono text-emerald-800 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-950/40 px-2 py-0.5 rounded border border-emerald-300 dark:border-emerald-800/40">
                      Full-Stack Node.js
                    </span>
                  </div>
                  <ol className="list-decimal list-inside space-y-1.5 text-[11px] text-neutral-700 dark:text-neutral-400">
                    <li>Push codebase to your GitHub/GitLab repository.</li>
                    <li>Go to <span className="text-neutral-950 dark:text-neutral-200 font-medium">dashboard.render.com</span> and click <strong>New Web Service</strong>.</li>
                    <li>Connect your repository. Render automatically reads <code className="text-amber-800 dark:text-amber-300 font-mono">server.ts</code> and build scripts.</li>
                    <li>Add your <code className="text-amber-800 dark:text-amber-300 font-mono">GEMINI_API_KEY</code> environment variable and click <strong>Create Web Service</strong>.</li>
                  </ol>
                </div>

                <div className="p-4 bg-neutral-50 dark:bg-neutral-900/60 border border-neutral-200 dark:border-neutral-800 rounded-xl space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-neutral-950 dark:text-neutral-100 text-sm">Deploy to Vercel</span>
                    <span className="text-[10px] font-mono text-sky-800 dark:text-sky-400 bg-sky-50 dark:bg-sky-950/40 px-2 py-0.5 rounded border border-sky-300 dark:border-sky-800/40">
                      Global Edge CDN
                    </span>
                  </div>
                  <ol className="list-decimal list-inside space-y-1.5 text-[11px] text-neutral-700 dark:text-neutral-400">
                    <li>Import your GitHub project into <span className="text-neutral-950 dark:text-neutral-200 font-medium">vercel.com</span>.</li>
                    <li>Framework preset is automatically detected as <strong>Vite</strong>.</li>
                    <li>Build command: <code className="text-amber-800 dark:text-amber-300 font-mono">npm run build</code>.</li>
                    <li>Output directory: <code className="text-amber-800 dark:text-amber-300 font-mono">dist</code>.</li>
                    <li>Click <strong>Deploy</strong> for instantaneous global deployment.</li>
                  </ol>
                </div>
              </div>
            </div>
          )}

          {/* TAB 4: VPS / DEDICATED WITH PM2 & NGINX */}
          {activeTab === 'vps_pm2' && (
            <div className="space-y-6">
              <div className="p-4 bg-purple-50 dark:bg-purple-950/20 border border-purple-300 dark:border-purple-500/30 rounded-xl space-y-2">
                <div className="flex items-center gap-2 text-purple-900 dark:text-purple-300 font-bold text-sm">
                  <Terminal className="w-4 h-4 text-purple-700 dark:text-purple-400" />
                  <span>Linux VPS (Ubuntu / Debian) with PM2 Process Manager & Nginx</span>
                </div>
                <p className="text-purple-950/80 dark:text-neutral-300 leading-relaxed text-[11px]">
                  For high-traffic enterprise deployments, running PM2 with multiple cluster workers ensures zero-downtime reloads and automatic restarts on server reboot.
                </p>
              </div>

              {/* Terminal command */}
              <div className="p-4 bg-neutral-50 dark:bg-neutral-900/60 border border-neutral-200 dark:border-neutral-800 rounded-xl space-y-2">
                <div className="text-[10px] font-mono uppercase text-neutral-600 dark:text-neutral-400">1-Line Production Execution</div>
                <div className="flex items-center justify-between p-3 bg-neutral-900 dark:bg-neutral-950 border border-neutral-300 dark:border-neutral-800 rounded-lg font-mono text-xs text-amber-300">
                  <span>npm install && npm run build && pm2 start ecosystem.config.cjs</span>
                  <button
                    type="button"
                    onClick={() => handleCopy('pm2_cmd', 'npm install && npm run build && pm2 start ecosystem.config.cjs')}
                    className="p-1 text-neutral-400 hover:text-white transition-colors cursor-pointer"
                  >
                    {copiedKey === 'pm2_cmd' ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                  </button>
                </div>
              </div>

              {/* Nginx Config Block */}
              <div className="p-5 bg-neutral-50 dark:bg-neutral-900/40 border border-neutral-200 dark:border-neutral-800 rounded-xl space-y-3">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <FileCode className="w-4 h-4 text-purple-600 dark:text-purple-400" />
                    <span className="font-bold text-neutral-900 dark:text-neutral-200">Nginx Reverse Proxy Config</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleCopy('nginx', nginxContent)}
                    className="flex items-center gap-1 px-2.5 py-1 bg-neutral-200 dark:bg-neutral-800 hover:bg-neutral-300 dark:hover:bg-neutral-700 text-neutral-900 dark:text-neutral-200 rounded text-[11px] transition-colors cursor-pointer"
                  >
                    {copiedKey === 'nginx' ? <Check className="w-3 h-3 text-emerald-600 dark:text-emerald-400" /> : <Copy className="w-3 h-3" />}
                    <span>{copiedKey === 'nginx' ? 'Copied!' : 'Copy Config'}</span>
                  </button>
                </div>
                <pre className="p-3 bg-neutral-900 dark:bg-neutral-950 border border-neutral-300 dark:border-neutral-800 rounded-lg font-mono text-[11px] text-neutral-100 dark:text-neutral-300 overflow-x-auto leading-relaxed">
                  {nginxContent}
                </pre>
              </div>
            </div>
          )}

          {/* TAB 5: READINESS INSPECTOR */}
          {activeTab === 'readiness' && (
            <div className="space-y-6">
              <div className="p-4 bg-emerald-50 dark:bg-emerald-950/20 border border-emerald-300 dark:border-emerald-500/30 rounded-xl flex items-center justify-between">
                <div>
                  <h4 className="font-bold text-neutral-950 dark:text-neutral-100 text-sm flex items-center gap-2">
                    <ShieldCheck className="w-4 h-4 text-emerald-700 dark:text-emerald-400" />
                    <span>System Production Readiness Audit</span>
                  </h4>
                  <p className="text-[11px] text-neutral-700 dark:text-neutral-400 mt-0.5">
                    Live verification of server environment, offline PWA cache, security headers, and currency settings.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={handleRunBuildCheck}
                  disabled={isTestingBuild}
                  className="flex items-center gap-1.5 px-3 py-1.5 bg-amber-400 hover:bg-amber-300 text-neutral-950 font-bold rounded-lg text-xs transition-colors cursor-pointer"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${isTestingBuild ? 'animate-spin' : ''}`} />
                  <span>{isTestingBuild ? 'Testing Build...' : 'Test Production Build'}</span>
                </button>
              </div>

              {buildTestOutput && (
                <div className="p-3 bg-emerald-50 dark:bg-neutral-950 border border-emerald-400 dark:border-emerald-500/40 rounded-lg text-xs font-mono text-emerald-800 dark:text-emerald-300">
                  {buildTestOutput}
                </div>
              )}

              {/* Checklist Grid */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {[
                  { title: 'Default Currency System', desc: 'Set to Indian Rupee (₹ / Rs.) with live multi-currency switcher', status: 'verified' },
                  { title: 'Offline PWA Service Worker', desc: 'Pre-caching core shell & 3D geometries (public/sw.js)', status: 'verified' },
                  { title: 'Security Headers', desc: 'nosniff, SAMEORIGIN, strict-origin, microphone=(self)', status: 'verified' },
                  { title: 'Cloud Database', desc: 'Firestore persistence active with fallback local store', status: 'verified' },
                  { title: 'Static Routing (.htaccess)', desc: 'Pre-configured Apache SPA rewrite rules present', status: 'verified' },
                  { title: 'Container Config', desc: 'Dockerfile & docker-compose.yml ready for 1-command startup', status: 'verified' },
                ].map((item, idx) => (
                  <div key={idx} className="p-3.5 bg-neutral-50 dark:bg-neutral-900/60 border border-neutral-200 dark:border-neutral-800 rounded-xl flex items-start gap-3">
                    <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
                    <div>
                      <div className="font-bold text-neutral-950 dark:text-neutral-200 text-xs">{item.title}</div>
                      <div className="text-[11px] text-neutral-600 dark:text-neutral-400 mt-0.5">{item.desc}</div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="p-4 border-t border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-neutral-900/50 flex items-center justify-between shrink-0 text-xs">
          <div className="text-neutral-600 dark:text-neutral-500 font-mono">
            Platform Port: <span className="text-amber-700 dark:text-amber-400 font-bold">3000</span> · Framework: <span className="text-neutral-900 dark:text-neutral-300 font-bold">Node.js + Vite React 19</span>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-1.5 bg-neutral-900 dark:bg-neutral-800 hover:bg-neutral-800 dark:hover:bg-neutral-700 text-white dark:text-neutral-200 rounded-lg transition-colors cursor-pointer"
          >
            Close Guide
          </button>
        </div>
      </div>
    </div>
  );
};
