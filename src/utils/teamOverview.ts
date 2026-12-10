import { DashboardData, User, VisibleProfile } from '../types';
import { daysWithoutSale } from './commercialRules';

export function hasZeroCommercialSales(metric?: DashboardData['latestByUser'][string]): boolean {
  return metric?.commercialMonthZeroSales ?? (metric?.monthlyTotalUf === 0);
}

export function daysWithoutSaleLabel(metric?: DashboardData['latestByUser'][string]): string {
  const days = daysWithoutSale(metric?.lastSaleDate);
  if (days === null) return /^sin ventas?$/i.test(metric?.daysWithoutSaleText ?? '') ? 'Sin ventas registradas' : 'Sin fecha de última venta';
  return days === 1 ? '1 día sin vender' : `${days} días sin vender`;
}

export function scopedSellers(data: DashboardData, user: User, scope?: VisibleProfile) {
  return data.profiles.filter(p => p.role === 'seller' && p.active && p.employmentStatus === 'active'
    && (user.role === 'admin' || ['commercial_manager','sales_director'].includes(user.role)
      || user.role === 'sales_manager' && p.salesManagerId === user.id
      || user.role === 'coordinator' && p.supervisorId === user.id
      || user.role === 'seller' && p.id === user.id)
    && (!scope || scope.role === 'coordinator' && p.supervisorId === scope.id
      || scope.role === 'sales_manager' && p.salesManagerId === scope.id));
}

export function teamDaysWithoutSale(sellers: VisibleProfile[], data: Pick<DashboardData,'latestByUser'>, now = new Date()) {
  // A team sold when ANY seller in its scope last sold. Monthly zero-sales
  // headcount is a separate metric; missing dates do not erase known sales.
  const days=sellers.map(p=>daysWithoutSale(data.latestByUser[p.id]?.lastSaleDate,now))
    .filter((day):day is number=>day!==null);
  return days.length?Math.min(...days):null;
}

const activationFormat = new Intl.NumberFormat('es-CL', { style:'percent', maximumFractionDigits:0 });
const salesFormat = new Intl.NumberFormat('es-CL', { maximumFractionDigits:2 });

export function activeSellerSalesDetail(sellers: VisibleProfile[], latest: DashboardData['latestByUser']) {
  let sold = 0, unknown = 0;
  for (const seller of sellers) {
    const zeroSales = latest[seller.id]?.commercialMonthZeroSales;
    if (zeroSales === false) sold++;
    if (zeroSales === undefined) unknown++;
  }
  if (unknown === sellers.length) return undefined;
  const missing = unknown ? ` · ${unknown} sin dato` : '';
  return `${sold} de ${sellers.length} ejecutivos con ventas${missing}`;
}

export function teamProductivity(data: DashboardData, scopeId?: string) {
  const units = data.profiles.filter(p=>p.role==='sales_manager' && p.active && p.employmentStatus==='active' &&
    (!scopeId || p.id===scopeId));
  const hasMetrics = (profile: VisibleProfile) => {
    const metric = data.latestByUser[profile.id];
    return Boolean(metric?.teamAverageHeadcount && metric.teamSellersWithSales!==undefined && metric.teamValidSales!==undefined);
  };
  const coordinators = data.profiles.filter(p=>p.role==='coordinator' && p.active && p.employmentStatus==='active' &&
    (!scopeId || p.id===scopeId || p.salesManagerId===scopeId));
  const teams = units.length && units.every(hasMetrics) ? units : coordinators;
  let averageHeadcount = 0, sellersWithSales = 0, validSales = 0, covered = 0;
  for (const team of teams) {
    const metric = data.latestByUser[team.id];
    if (!metric?.teamAverageHeadcount || metric.teamSellersWithSales===undefined || metric.teamValidSales===undefined) continue;
    averageHeadcount += metric.teamAverageHeadcount;
    sellersWithSales += metric.teamSellersWithSales;
    validSales += metric.teamValidSales;
    covered++;
  }
  return {
    activation: averageHeadcount ? activationFormat.format(sellersWithSales/averageHeadcount) : 'Sin dato',
    sales: averageHeadcount ? salesFormat.format(validSales/averageHeadcount) : 'Sin dato',
    coverage: covered>0 && covered<teams.length ? `${covered} de ${teams.length} equipos con datos` : undefined,
  };
}

export function scopeDebt(sellers: VisibleProfile[], data: DashboardData, scopeId?: string): number | undefined {
  const direct = scopeId ? data.latestByUser[scopeId]?.debtSalesCount : undefined;
  if (direct !== undefined) return direct;
  if (!scopeId) {
    const units = data.profiles.filter(p => p.role === 'sales_manager' && p.active && p.employmentStatus === 'active');
    if (units.length && units.every(p => data.latestByUser[p.id]?.debtSalesCount !== undefined)) {
      return units.reduce((sum, p) => sum + data.latestByUser[p.id]!.debtSalesCount!, 0);
    }
  }
  const values = sellers.map(p => data.latestByUser[p.id]?.debtSalesCount).filter((n): n is number => n !== undefined);
  return values.length ? values.reduce((sum, n) => sum + n, 0) : undefined;
}

export function teamSummary(sellers: VisibleProfile[], data: DashboardData, scopeId?: string) {
  const metrics = sellers.map(p => data.latestByUser[p.id]);
  const productivity = metrics.map(m => m?.productivity).filter((n): n is number => n !== undefined);
  return {
    debt: scopeDebt(sellers, data, scopeId) ?? 0,
    productivity: productivity.length ? productivity.reduce((sum,n) => sum+n,0)/productivity.length : undefined,
    zero: metrics.filter(hasZeroCommercialSales).length,
    days: teamDaysWithoutSale(sellers,data),
  };
}
