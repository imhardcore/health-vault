/**
 * RecordsPage（/records）——病历与报告列表。
 * `?type=lab|prescription|…` 用于从首页卡片带入初始筛选；换 query 时用 key 重置视图状态。
 */
import { RecordsView } from '../components/records/RecordsView';
import { useCurrentRoute } from '../data/useRoute';
import type { RecordPayload } from '../domain/schemas';

type Kind = RecordPayload['kind'];
const KINDS: Kind[] = ['outpatient', 'inpatient', 'imaging', 'lab', 'prescription'];

export default function RecordsPage() {
  const route = useCurrentRoute();
  const raw = route.query.type;
  const initialKind = KINDS.includes(raw as Kind) ? (raw as Kind) : 'all';

  return (
    <RecordsView
      key={initialKind}
      title="病历与报告"
      description="按类型筛选门诊、住院、影像、检验与处方记录"
      initialKind={initialKind}
    />
  );
}
