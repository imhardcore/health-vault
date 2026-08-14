/**
 * SettingsPage（/settings）——外观（主题/字号/密度/对比）+ 安全（锁定/恢复短语）。
 * 外观状态由 ui.store 写 <html> 的 data-*，由 index.css 的四态 token 层消费。
 */
import { useState, type ReactNode } from 'react';
import {
  Button,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  Icon,
  Notice,
  Segmented,
  Switch,
  pushToast,
} from '../components/ui';
import { useNavigate } from '../data/useRoute';
import { VAULT_ERROR_TEXT, VaultError } from '../domain/errors';
import { exportRecoveryPhrase } from '../domain/vault';
import { useUiStore } from '../store/ui.store';
import { useVaultStore } from '../store/vault.store';

function Row({
  title,
  description,
  children,
}: {
  title: string;
  description?: string;
  children: ReactNode;
}) {
  return (
    <div className="flex items-center gap-space-4 px-space-4 py-space-3">
      <div className="min-w-0 flex-1">
        <p className="text-sm text-fg">{title}</p>
        {description ? <p className="mt-0.5 text-xs text-meta">{description}</p> : null}
      </div>
      <div className="shrink-0">{children}</div>
    </div>
  );
}

export default function SettingsPage() {
  const ui = useUiStore();
  const navigate = useNavigate();
  const lock = useVaultStore((s) => s.lock);
  const members = useVaultStore((s) => s.members);
  const [phrase, setPhrase] = useState<string[] | null>(null);

  async function handleExport(): Promise<void> {
    try {
      setPhrase(await exportRecoveryPhrase());
    } catch (err) {
      pushToast({
        variant: 'danger',
        title: '导出失败',
        description: err instanceof VaultError ? VAULT_ERROR_TEXT[err.code] : String(err),
      });
    }
  }

  return (
    <div className="flex flex-col gap-space-4">
      <header>
        <h1 className="text-xl font-medium text-fg">我的</h1>
        <p className="text-sm text-muted">外观偏好与保险库安全设置</p>
      </header>

      <section className="rounded-md border border-border bg-surface">
        <h2 className="border-b border-border-soft px-space-4 py-space-3 text-sm font-medium">外观</h2>
        <div className="divide-y divide-border-soft">
          <Row title="深色主题" description="也可跟随系统偏好自动切换">
            <Switch
              checked={ui.theme === 'dark'}
              onCheckedChange={(checked) => ui.setTheme(checked ? 'dark' : 'light')}
              aria-label="深色主题"
            />
          </Row>
          <Row title="字号" description="适老化：整体字号提升一档">
            <Segmented
              label="字号"
              value={ui.fontscale}
              onChange={ui.setFontScale}
              options={[
                { value: 'normal', label: '标准' },
                { value: 'large', label: '大' },
              ]}
            />
          </Row>
          <Row title="信息密度" description="紧凑模式收窄卡片与分组间距">
            <Segmented
              label="信息密度"
              value={ui.density}
              onChange={ui.setDensity}
              options={[
                { value: 'normal', label: '标准' },
                { value: 'compact', label: '紧凑' },
              ]}
            />
          </Row>
          <Row title="高对比文字" description="加深正文与次要文字对比度">
            <Switch
              checked={ui.contrast === 'high'}
              onCheckedChange={(checked) => ui.setContrast(checked ? 'high' : 'normal')}
              aria-label="高对比文字"
            />
          </Row>
        </div>
      </section>

      <section className="rounded-md border border-border bg-surface">
        <h2 className="border-b border-border-soft px-space-4 py-space-3 text-sm font-medium">
          档案与安全
        </h2>
        <div className="divide-y divide-border-soft">
          <Row title="家庭成员" description={`已建立 ${String(members.length)} 位成员档案`}>
            <Button variant="secondary" size="sm" onClick={() => navigate('members')}>
              管理
            </Button>
          </Row>
          <Row title="恢复短语" description="忘记主口令时唯一的找回方式，请离线保存">
            <Button variant="secondary" size="sm" onClick={() => void handleExport()}>
              <Icon name="keyRound" size={16} />
              查看
            </Button>
          </Row>
          <Row title="立即锁定" description="页面隐藏超过 5 分钟也会自动锁定">
            <Button variant="danger" size="sm" onClick={() => void lock()}>
              <Icon name="lock" size={16} />
              锁定
            </Button>
          </Row>
        </div>
      </section>

      <Notice tone="info" icon="database">
        所有数据存储在本机浏览器（IndexedDB + OPFS），密钥由主口令派生，不会离开设备。
      </Notice>

      <Dialog open={phrase !== null} onOpenChange={(open) => {
          if (!open) setPhrase(null);
        }}>
        <DialogContent className="max-w-[26rem]">
          <DialogHeader>
            <DialogTitle>恢复短语</DialogTitle>
            <DialogDescription>请离线抄写保存，任何人拿到它都能解密你的全部数据。</DialogDescription>
          </DialogHeader>
          <ol className="grid grid-cols-3 gap-space-2 rounded-sm border border-border bg-surface-warm p-space-3">
            {(phrase ?? []).map((word, index) => (
              <li key={word + String(index)} className="num text-xs text-fg-2">
                <span className="mr-1 text-meta">{index + 1}.</span>
                {word}
              </li>
            ))}
          </ol>
        </DialogContent>
      </Dialog>
    </div>
  );
}
