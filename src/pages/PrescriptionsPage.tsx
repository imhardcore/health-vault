/**
 * PrescriptionsPage（/prescriptions）——处方视图。
 * 同 ReportsPage：records 域的过滤视图，固定 payload.kind = 'prescription'。
 */
import { RecordsView } from '../components/records/RecordsView';

export default function PrescriptionsPage() {
  return (
    <RecordsView
      title="处方记录"
      description="医生开具的药品、规格与用法用量，可与用药计划相互对照"
      fixedKind="prescription"
    />
  );
}
