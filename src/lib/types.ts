export interface UserDTO {
  id: string;
  username: string;
  email: string;
  displayName: string;
  avatarColor: string;
  createdAt: string;
}

export interface LinkedAccountDTO {
  id: string;
  platform: string;
  accountLabel: string;
  handle: string;
  profileId: string | null;
  launchFlagTemplate: string | null;
  sessionStatus: string;
  notes: string | null;
  createdAt: string;
  _count?: { games: number };
}

export interface CloudSaveDTO {
  id: string;
  gameId: string;
  deviceId: string | null;
  label: string;
  fileName: string;
  sizeBytes: number;
  checksum: string;
  createdAt: string;
  device?: { id: string; name: string; platform: string } | null;
  game?: { id: string; title: string; platform: string; accentColor: string } | null;
}

export interface DeviceGameConfigDTO {
  id: string;
  deviceId: string;
  gameId: string;
  executablePath: string | null;
  savePath: string | null;
  isInstalled: boolean;
}

export interface GameDTO {
  id: string;
  slug: string | null;
  title: string;
  category: string;
  platform: string;
  description: string | null;
  coverUrl: string | null;
  bannerUrl: string | null;
  accentColor: string;
  launchUri: string | null;
  executablePath: string | null;
  launchArgs: string | null;
  savePath: string | null;
  autoSyncSaves: boolean;
  isFavorite: boolean;
  playtimeMinutes: number;
  launchCount: number;
  lastPlayedAt: string | null;
  updateStatus?: string;
  lastUpdateCheckAt?: string | null;
  linkedAccountId: string | null;
  linkedAccount: LinkedAccountDTO | null;
  cloudSaves?: CloudSaveDTO[];
  deviceConfigs?: DeviceGameConfigDTO[];
  _count?: { cloudSaves: number; launchJobs: number };
  createdAt: string;
  updatedAt: string;
}

export interface DeviceDTO {
  id: string;
  name: string;
  platform: string;
  hostname: string | null;
  pairingToken?: string;
  status: string;
  detectedAppsJson: string | null;
  lastSeenAt: string | null;
  createdAt: string;
}

export interface LaunchJobDTO {
  id: string;
  gameId: string;
  deviceId: string | null;
  mode: string;
  status: string;
  syncSavesBefore: boolean;
  message: string | null;
  startedAt: string | null;
  endedAt: string | null;
  createdAt: string;
  game?: { id: string; title: string; platform: string; accentColor: string };
  device?: { id: string; name: string; platform: string } | null;
}

export interface ChatUserDTO {
  id: string;
  username: string;
  displayName: string;
  avatarColor: string;
}

export interface FriendDTO {
  friendshipId: string;
  user: ChatUserDTO;
  lastMessage: {
    id: string;
    content: string;
    senderId: string;
    createdAt: string;
  } | null;
  unreadCount: number;
}

export interface FriendRequestDTO {
  id: string;
  direction: "INCOMING" | "OUTGOING";
  user: ChatUserDTO;
  createdAt: string;
}

export interface ChatMessageDTO {
  id: string;
  senderId: string;
  recipientId: string;
  content: string;
  readAt: string | null;
  createdAt: string;
  sender?: ChatUserDTO;
}
