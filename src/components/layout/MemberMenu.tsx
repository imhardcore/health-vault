/**
 * MemberMenu（原型 .member-btn + .dropdown，FRONTEND-SPEC §4.3）。
 * Radix DropdownMenu 自带 aria-expanded / aria-haspopup / role=menu；
 * 成员单选用 DropdownMenuRadioItem（role=menuitemradio + aria-checked）。
 */
import { useNavigate } from '../../data/useRoute';
import { useVaultStore } from '../../store/vault.store';
import {
  Avatar,
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
  Icon,
} from '../ui';

const RELATION_TEXT: Record<string, string> = {
  self: '本人',
  parent: '父母',
  child: '子女',
  spouse: '配偶',
  other: '其他',
};

export function MemberMenu() {
  const members = useVaultStore((s) => s.members);
  const currentMemberId = useVaultStore((s) => s.currentMemberId);
  const switchMember = useVaultStore((s) => s.switchMember);
  const navigate = useNavigate();

  const current = members.find((m) => m.id === currentMemberId);
  const label = current?.displayName ?? '未选择成员';

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button
          type="button"
          aria-label={`当前成员 ${label}，切换成员`}
          className="inline-flex h-9 items-center gap-space-2 rounded-pill border border-border bg-surface pl-1 pr-space-2 text-sm text-fg transition-colors duration-fast ease-standard hover:bg-surface-warm"
        >
          <Avatar name={label} size="sm" />
          <span className="hidden max-w-[8rem] truncate sm:inline">{label}</span>
          <Icon name="chevronDown" size={14} className="text-meta" />
        </button>
      </DropdownMenuTrigger>

      <DropdownMenuContent align="end" className="w-56">
        <DropdownMenuLabel>切换成员档案</DropdownMenuLabel>
        <DropdownMenuRadioGroup
          value={currentMemberId ?? ''}
          onValueChange={(value) => switchMember(value)}
        >
          {members.map((member) => (
            <DropdownMenuRadioItem key={member.id} value={member.id}>
              <span className="min-w-0 flex-1 truncate">{member.displayName}</span>
              <span className="ml-space-2 shrink-0 text-xs text-meta">
                {RELATION_TEXT[member.relationship] ?? member.relationship}
              </span>
            </DropdownMenuRadioItem>
          ))}
        </DropdownMenuRadioGroup>

        <DropdownMenuSeparator />
        <DropdownMenuItem onSelect={() => navigate('members')}>
          <Icon name="userPlus" size={16} />
          管理家庭成员
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
