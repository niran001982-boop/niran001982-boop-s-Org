export type MemberRole = 'DRIVER' | 'FLEET' | 'SHIPPER';
export type ViewTab = 'shipper' | 'carrier' | 'fleet' | 'tax';

export interface JobTrackingTimestamps {
  loadingStart?: string;
  loadingEnd?: string;
  inTransit?: string;
  unloadingStart?: string;
  unloadingEnd?: string;
}

export interface JobCounterOffer {
  id: string;
  driverName: string;
  driverPlate: string;
  offerAmount: number;
  reason: string;
  time: string;
}

export interface JobEvidenceItem {
  image: string;
  uploadedAt: string;
}

export interface JobEvidence {
  slipTransfer?: JobEvidenceItem;
  epod?: JobEvidenceItem;
}

export interface JobChatMessage {
  sender: string;
  text: string;
  time: string;
}

export interface Job {
  id: string;
  contractType: string;
  payerEntity: 'CORP' | 'INDIVIDUAL';
  origin: string;
  dest: string;
  multiDrop: string;
  date: string;
  time: string;
  truckType: string;
  reqVehicleType?: string;
  reqVehicleDetail?: string;
  reqMinWidth?: number | null;
  reqMinLength?: number | null;
  reqMinHeight?: number | null;
  cargoWeightTon?: number | null;
  cargo: string;
  freightFee: number;
  benchmarkFee: number;
  laborFee: number;
  extraFee: number;
  isUrgentBoost: boolean;
  paymentTerm: string;
  shipperPhone: string;
  status: 'OPEN' | 'ACCEPTED';
  driverName: string;
  driverPlate: string;
  trackingStage: number;
  timestamps: JobTrackingTimestamps;
  unloadingTransferConfirmed: boolean;
  unloadingTransferTime?: string;
  detentionSeconds: number;
  detentionRunning: boolean;
  counterOffers: JobCounterOffer[];
  evidence: JobEvidence;
  driverRating: number;
  chats: JobChatMessage[];
}

export interface MemberDocs {
  frontId?: string;
  backId?: string;
  bizDoc?: string;
  licenseDoc?: string;
  truckPhoto?: string;
}

export interface Member {
  id: string;
  role: MemberRole;
  name: string;
  phone: string;
  taxId: string;
  idExpiry?: string;
  address?: string;
  companyBranch?: string;
  defaultCargo?: string;
  bankName?: string;
  bankAcc?: string;
  truckPlate?: string;
  licenseExpiry?: string;
  vehicleType?: string;
  vehicleDetail?: string;
  truckWidth?: number | null;
  truckLength?: number | null;
  truckHeight?: number | null;
  maxWeightTon?: number | null;
  avatarUrl?: string;
  taxVerified: boolean;
  approved?: boolean;
  freeJobQuota: number;
  walletBalance?: number;
  referralCode: string;
  referralCount: number;
  docs?: MemberDocs;
}

export interface FleetTruck {
  id: string;
  plate: string;
  kind: string;
  vehicleDetail?: string;
  truckWidth?: number | null;
  truckLength?: number | null;
  truckHeight?: number | null;
  maxWeightTon?: number | null;
  location: string;
  status: 'READY' | 'BUSY' | 'MAINTENANCE';
}

export interface SavedWarehouse {
  name: string;
  origin: string;
  dest: string;
  cargo: string;
}

export interface BlacklistRecord {
  id: string;
  target: string;
  issue: string;
  detail: string;
  status: 'SUSPENDED' | 'UNDER_REVIEW';
}

export interface AdminRevenueLog {
  id: string;
  jobId: string;
  type: string;
  fee: number;
  date: string;
  slipUrl?: string;
}

export interface ShopConfig {
  name: string;
  promptpay: string;
  adsText: string;
}

export interface LensongCloudState {
  adminRevenue: number;
  adminRevenueLogs: AdminRevenueLog[];
  registeredMembers: Member[];
  shopConfig: ShopConfig;
  savedWarehouses: SavedWarehouse[];
  blacklistRecords: BlacklistRecord[];
  jobs: Job[];
  fleetTrucks: FleetTruck[];
  updatedAt?: number;
  lastUpdatedBy?: string;
}
