export type UserRole = 'seller' | 'coordinator' | 'sales_manager' | 'commercial_manager' | 'sales_director' | 'admin' | 'audiovisual';
export type EmploymentStatus = 'active' | 'detached' | 'medical_leave' | 'vacation' | 'course';

export const employmentStatusLabels: Record<EmploymentStatus, string> = {
  active: 'Activo/a',
  detached: 'Desvinculado/a',
  medical_leave: 'Licencia',
  vacation: 'Vacaciones',
  course: 'En curso · sin acceso',
};

export const roleLabels: Record<UserRole, string> = {
  seller: 'Vendedor/a',
  coordinator: 'Coordinador/a',
  sales_manager: 'Jefe/a de ventas',
  commercial_manager: 'Jefe Comercial',
  sales_director: 'Gerente de Ventas',
  admin: 'Administrador/a',
  audiovisual: 'Audiovisual',
};

export interface User {
  id: string;
  name: string;
  displayName?: string;
  email: string;
  rut: string;
  role: UserRole;
  avatar: string;
  teamId: string;
  teamName?: string;
  supervisorId: string;
  coordinatorName?: string;
  salesManagerId: string;
  joinDate: string;
  birthDate?: string;
  employmentStatus: EmploymentStatus;
  active: boolean;
  mustChangePassword: boolean;
}

export type SnapshotKind =
  | 'commercial'
  | 'sales'
  | 'emission'
  | 'senior'
  | 'category'
  | 'delinquency'
  | 'sauce'
  | 'salesforce'
  | 'ranking';

export const snapshotKindLabels: Record<SnapshotKind, string> = {
  commercial: 'Avance comercial',
  sales: 'Venta emitida',
  emission: 'Emisión',
  senior: 'Senior',
  category: 'Categorización',
  delinquency: 'Mora',
  sauce: 'Sauce',
  salesforce: 'Salesforce',
  ranking: 'Ranking',
};

export const snapshotRefreshCadence: Record<SnapshotKind, string> = {
  commercial: 'Panel anual y mes comercial',
  sales: 'Diaria o cada 2 días',
  emission: '1 vez por semana',
  senior: 'Según vigencia de la carrera',
  category: 'Según cierre del mes comercial',
  delinquency: '1 vez por semana',
  sauce: '2 veces al mes',
  salesforce: 'Según actualización operativa',
  ranking: 'Se calcula automáticamente',
};

export interface MetricSnapshot {
  goalSlot?: 'current'|'previous';
  monthlyTotalUf?: number;
  commercialMonthZeroSales?: boolean;
  teamAverageHeadcount?: number;
  teamSellersWithSales?: number;
  teamValidSales?: number;
  seniorLabel?: string;
  goalPending?: boolean;
  nextGoalLevel?: string;
  categorySmadCount?: number;
  categorySmadRemaining?: number;
  seniorSmadCount?: number;
  seniorSmadRemaining?: number;
  annualCancellationUf?: number;
  categoryUf?: number;
  categoryTargetUf?: number;
  categoryRemaining?: string;
  categoryLabel?: string;
    seniorRemaining?: string;
    seniorTargetUf?: number;
  debtUf08?: number;
  debtSalesCount?: number;
  sauceRisk?: number;
  id: number;
  batchId: string;
  userId: string;
  kind: SnapshotKind;
  periodStart: string;
  periodEnd: string;
  sourceName: string;
  publishedAt: string;
  productionUf?: number;
  grossUf?: number;
  sepulturaUf?: number;
  ssffUf?: number;
  cinerarioUf?: number;
  ssaaUf?: number;
  emittedUf?: number;
  notEmittedUf?: number;
  categoryEmittedUf?: number;
  categoryNotEmittedUf?: number;
  seniorEmittedUf?: number;
  seniorNotEmittedUf?: number;
  notUploadedUf?: number;
  cancellationUf?: number;
  cancellationCount?: number;
  sungUf?: number;
  quarterTotalUf?: number;
  eligibleTotalUf?: number;
  businessCount?: number;
  productivity?: number;
  smadCount?: number;
  smadRemaining?: number;
  restCount?: number;
  restRemaining?: number;
  ssffCount?: number;
  ssffRemaining?: number;
  delinquentClientsCount?: number;
  delinquencyRate?: number;
  salesforceRecords?: number;
  tenureMonths?: number;
  rankingPosition?: number;
  category?: string;
  seniorLevel?: string;
  seniorTrack?: string;
  estimatedPrizeClp?: number;
  lastSaleDate?: string;
  daysWithoutSale?: number;
  daysWithoutSaleText?: string;
  debtInstallmentsCount?: number;
  debtUf0?: number;
  debtUf8?: number;
  seniorStatus?: 'open' | 'closed';
}

export interface VisibleProfile {
  id: string;
  name: string;
  displayName?: string;
  role: UserRole;
  avatar: string;
  teamId: string;
  teamName?: string;
  supervisorId: string;
  salesManagerId: string;
  birthDate?: string;
  employmentStatus: EmploymentStatus;
  active: boolean;
}

export interface DashboardData {
  teamProductivityPeriod?: string;
  productivityFromPreviousMonth?: boolean;
  scopeSalesTotals?: {annualGross:number;annualEmitted:number;monthlyGross:number;monthlyEmitted:number};
  salesTotalsByScope?: Record<string,{annualGross:number;annualEmitted:number;monthlyGross:number;monthlyEmitted:number}>;
  rankingExecutiveCount?: number;
  displayLabels?: Record<string,string>;
  profiles: VisibleProfile[];
  snapshots: MetricSnapshot[];
  latestByUser: Record<string, Partial<MetricSnapshot>>;
  annualEmittedUfByUser: Record<string, number>;
  monthlyEmittedUfByUser: Record<string, number>;
  annualTotalUfByUser: Record<string, number>;
  monthlyTotalUfByUser: Record<string, number>;
  periodLabel: string;
  seniorOpen: boolean;
}

export interface AdminUser {
  id: string;
  name: string;
  rut: string;
  role: UserRole;
  employmentStatus: EmploymentStatus;
  active: boolean;
  teamId: string;
  supervisorId: string;
  salesManagerId: string;
  createdAt: string;
}

export interface PasswordResetRequest {
  id: string;
  userId: string;
  status: 'pending' | 'resolved' | 'dismissed';
  requestCount: number;
  requestedAt: string;
  lastRequestedAt: string;
}

export interface ExecutiveMetrics {
  userId: string;
  ufSold: number;
  delinquencyRate: number;
  businessCount: number;
  salesforceRecords: number;
  rankingPosition: number;
  updatedAt: string;
}

export type GoalStatus = 'completed' | 'in_progress' | 'pending';
export type GoalMetric = 'uf' | 'businesses' | 'delinquency';

export interface Goal {
  id: string;
  name: string;
  type: string;
  startDate: string;
  endDate: string;
  metric: GoalMetric;
  currentValue: number;
  targetValue: number;
  unit: 'UF' | '%' | 'negocios';
  level: string;
  status: GoalStatus;
}

export interface Competition {
  id: string;
  name: string;
  type: 'category' | 'senior' | 'monthly' | 'custom';
  startDate: string;
  endDate: string;
  metric: GoalMetric;
  active: boolean;
}

export interface RankingEntry {
  userId: string;
  name: string;
  displayName?: string;
  entityType?: 'executive' | 'team' | 'unit' | 'coordinator';
  teamName?: string;
  avatar: string;
  value: number;
  emittedValue?: number;
  notEmittedValue?: number;
  position: number;
  teamId: string;
  subtitle?: string;
  isCurrentUser?: boolean;
}

export interface Team {
  id: string;
  name: string;
  salesManagerId: string;
  totalUF: number;
}

export interface NewsArticle {
  id: string;
  title: string;
  summary: string;
  body: string;
  image: string;
  imageUrl?: string;
  videoPath?: string;
  videoAspectRatio?: number;
  date: string;
  featured: boolean;
  category: string;
  eventMonth?: string;
  sortOrder?: number;
}

export interface GalleryPhoto {
  id: string;
  title: string;
  image?: string;
  imageUrl?: string;
  newsArticleId?: string;
  newsSectionId?: string;
  sortOrder: number;
}

export interface NewsSection {
  id: string;
  newsArticleId: string;
  title: string;
  description: string;
  sortOrder: number;
}

export interface ActivityItem {
  id: string;
  icon: string;
  title: string;
  description: string;
  relativeDate: string;
  tone: 'success' | 'gold' | 'neutral';
}

export type RankingMode = 'sellers' | 'teams' | 'management';
export type RankingPeriod = 'annual' | 'monthly';
