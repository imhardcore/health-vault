/**
 * 导航项定义（Sidebar / TabBar 共用）。
 * RouteName 严格七值（PLATFORM-ADAPTER-SPEC §2.3），/reports 与 /prescriptions 是
 * records 域的过滤视图，不占导航位。
 */
import type { RouteName } from '../../adapters/types';
import type { IconName } from '../ui';

export interface NavItem {
  name: RouteName;
  label: string;
  icon: IconName;
  /** 是否出现在移动端底部 TabBar（settings 只在侧栏与「我的」入口）。 */
  tab: boolean;
}

export const NAV_ITEMS: readonly NavItem[] = [
  { name: 'home', label: '首页', icon: 'home', tab: true },
  { name: 'records', label: '病历', icon: 'fileText', tab: true },
  { name: 'meds', label: '用药', icon: 'pill', tab: true },
  { name: 'metrics', label: '指标', icon: 'activity', tab: true },
  { name: 'members', label: '成员', icon: 'users', tab: true },
  { name: 'settings', label: '我的', icon: 'settings', tab: false },
];
