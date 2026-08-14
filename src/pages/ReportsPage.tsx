/**
 * ReportsPage（/reports）——检验报告视图。
 * 与 /records 同属 records 域，仅固定 payload.kind = 'lab'；
 * IRouter 已把该路径归一到 RouteName='records'，导航高亮共用「病历」项。
 */
import { RecordsView } from '../components/records/RecordsView';

export default function ReportsPage() {
  return (
    <RecordsView
      title="检验报告"
      description="化验单结果与参考范围，超出范围的读数会在指标趋势中标红"
      fixedKind="lab"
    />
  );
}
