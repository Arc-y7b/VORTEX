export type GameCategory = "GAME" | "LAUNCHER" | "WEB_CLOUD";

export type GamePlatform =
  | "ROBLOX"
  | "MINECRAFT"
  | "EPIC"
  | "STEAM"
  | "RIOT"
  | "BATTLENET"
  | "EA"
  | "UBISOFT"
  | "GOG"
  | "WEB"
  | "CUSTOM";

export interface CatalogPreset {
  slug: string;
  title: string;
  category: GameCategory;
  platform: GamePlatform;
  description: string;
  accentColor: string;
  badge: string;
  launchUri: string;
  defaultExecutablePaths: {
    WINDOWS?: string;
    MACOS?: string;
    LINUX?: string;
  };
  defaultSavePaths: {
    WINDOWS?: string;
    MACOS?: string;
    LINUX?: string;
  };
  supportsAccountFlag?: string;
}

export const PLATFORM_META: Record<
  GamePlatform,
  { label: string; color: string; short: string }
> = {
  ROBLOX: { label: "Roblox", color: "#38bdf8", short: "RBLX" },
  MINECRAFT: { label: "Minecraft", color: "#22c55e", short: "MC" },
  EPIC: { label: "Epic Games", color: "#a855f7", short: "EPIC" },
  STEAM: { label: "Steam", color: "#3b82f6", short: "STM" },
  RIOT: { label: "Riot Games", color: "#ef4444", short: "RIOT" },
  BATTLENET: { label: "Battle.net", color: "#0ea5e9", short: "BNET" },
  EA: { label: "EA App", color: "#f97316", short: "EA" },
  UBISOFT: { label: "Ubisoft Connect", color: "#6366f1", short: "UBI" },
  GOG: { label: "GOG Galaxy", color: "#c026d3", short: "GOG" },
  WEB: { label: "Web / Cloud", color: "#14b8a6", short: "WEB" },
  CUSTOM: { label: "Custom / Non-Steam", color: "#06b6d4", short: "APP" },
};

export const CATALOG_PRESETS: CatalogPreset[] = [
  {
    slug: "roblox",
    title: "Roblox",
    category: "GAME",
    platform: "ROBLOX",
    description:
      "Launch directly into Roblox Player or your favorite experiences with your linked Roblox profile synced across devices.",
    accentColor: "#38bdf8",
    badge: "Popular Game",
    launchUri: "roblox-player://",
    defaultExecutablePaths: {
      WINDOWS: "%LOCALAPPDATA%\\Roblox\\Versions\\RobloxPlayerLauncher.exe",
      MACOS: "/Applications/Roblox.app",
      LINUX: "flatpak run org.vinegarhq.Sober",
    },
    defaultSavePaths: {
      WINDOWS: "%LOCALAPPDATA%\\Roblox\\GlobalBasicSettings_13.xml",
      MACOS: "~/Library/Preferences/com.roblox.RobloxPlayer.plist",
    },
  },
  {
    slug: "minecraft",
    title: "Minecraft",
    category: "GAME",
    platform: "MINECRAFT",
    description:
      "Java & Bedrock launcher with automatic Cloud World Saves sync so your survival worlds follow you to every PC.",
    accentColor: "#22c55e",
    badge: "Cloud Saves Ready",
    launchUri: "minecraft://",
    defaultExecutablePaths: {
      WINDOWS: "C:\\XboxGames\\Minecraft Launcher\\Content\\Minecraft.exe",
      MACOS: "/Applications/Minecraft.app",
      LINUX: "minecraft-launcher",
    },
    defaultSavePaths: {
      WINDOWS: "%APPDATA%\\.minecraft\\saves",
      MACOS: "~/Library/Application Support/minecraft/saves",
      LINUX: "~/.minecraft/saves",
    },
    supportsAccountFlag: "--workDir",
  },
  {
    slug: "epic-games-launcher",
    title: "Epic Games Launcher",
    category: "LAUNCHER",
    platform: "EPIC",
    description:
      "Open the Epic Games Launcher on any paired device to access Fortnite, Rocket League, Unreal titles, and free weekly games.",
    accentColor: "#a855f7",
    badge: "Game Launcher",
    launchUri: "com.epicgames.launcher://",
    defaultExecutablePaths: {
      WINDOWS:
        "C:\\Program Files (x86)\\Epic Games\\Launcher\\Portal\\Binaries\\Win32\\EpicGamesLauncher.exe",
      MACOS: "/Applications/Epic Games Launcher.app",
      LINUX: "heroic",
    },
    defaultSavePaths: {},
  },
  {
    slug: "fortnite",
    title: "Fortnite",
    category: "GAME",
    platform: "EPIC",
    description:
      "Jump straight into Fortnite via Epic Games Launcher protocol without hunting through desktop shortcuts.",
    accentColor: "#8b5cf6",
    badge: "Battle Royale",
    launchUri:
      "com.epicgames.launcher://apps/fn%3A4fe75bbc5a674f4f9b356b5c90567da5%3AFortnite?action=launch&silent=true",
    defaultExecutablePaths: {
      WINDOWS:
        "C:\\Program Files\\Epic Games\\Fortnite\\FortniteGame\\Binaries\\Win64\\FortniteLauncher.exe",
    },
    defaultSavePaths: {
      WINDOWS:
        "%LOCALAPPDATA%\\FortniteGame\\Saved\\Config\\WindowsClient",
    },
  },
  {
    slug: "steam-launcher",
    title: "Steam",
    category: "LAUNCHER",
    platform: "STEAM",
    description:
      "Launch Steam Big Picture or main library directly from VORTEX alongside your non-Steam and cross-store games.",
    accentColor: "#3b82f6",
    badge: "Game Launcher",
    launchUri: "steam://open/main",
    defaultExecutablePaths: {
      WINDOWS: "C:\\Program Files (x86)\\Steam\\steam.exe",
      MACOS: "/Applications/Steam.app",
      LINUX: "steam",
    },
    defaultSavePaths: {},
  },
  {
    slug: "riot-client",
    title: "Riot Client",
    category: "LAUNCHER",
    platform: "RIOT",
    description:
      "Central launcher for VALORANT, League of Legends, and Teamfight Tactics with linked Riot ID profile tracking.",
    accentColor: "#ef4444",
    badge: "Game Launcher",
    launchUri: "riotclient://",
    defaultExecutablePaths: {
      WINDOWS: "C:\\Riot Games\\Riot Client\\RiotClientServices.exe",
      MACOS: "/Applications/Riot Client.app",
    },
    defaultSavePaths: {},
  },
  {
    slug: "valorant",
    title: "VALORANT",
    category: "GAME",
    platform: "RIOT",
    description:
      "Direct Riot Client launch configuration for VALORANT with synced crosshair & config backups.",
    accentColor: "#f43f5e",
    badge: "Tactical FPS",
    launchUri: "riotclient://launch-product=valorant&launch-patchline=live",
    defaultExecutablePaths: {
      WINDOWS: "C:\\Riot Games\\Riot Client\\RiotClientServices.exe",
    },
    defaultSavePaths: {
      WINDOWS: "%LOCALAPPDATA%\\VALORANT\\Saved\\Config",
    },
  },
  {
    slug: "battle-net",
    title: "Battle.net",
    category: "LAUNCHER",
    platform: "BATTLENET",
    description:
      "Launch Blizzard's Battle.net client for Overwatch 2, Call of Duty, Diablo IV, and World of Warcraft.",
    accentColor: "#0ea5e9",
    badge: "Game Launcher",
    launchUri: "battlenet://",
    defaultExecutablePaths: {
      WINDOWS: "C:\\Program Files (x86)\\Battle.net\\Battle.net Launcher.exe",
      MACOS: "/Applications/Battle.net.app",
    },
    defaultSavePaths: {},
  },
  {
    slug: "ea-app",
    title: "EA App",
    category: "LAUNCHER",
    platform: "EA",
    description:
      "Open the EA App for Apex Legends, EA Sports FC, The Sims 4, and Battlefield titles.",
    accentColor: "#f97316",
    badge: "Game Launcher",
    launchUri: "origin2://",
    defaultExecutablePaths: {
      WINDOWS: "C:\\Program Files\\Electronic Arts\\EA Desktop\\EA Desktop\\EADesktop.exe",
      MACOS: "/Applications/EA app.app",
    },
    defaultSavePaths: {},
  },
  {
    slug: "gog-galaxy",
    title: "GOG Galaxy",
    category: "LAUNCHER",
    platform: "GOG",
    description:
      "DRM-free library launcher with full support for backing up local saves to VORTEX Cloud.",
    accentColor: "#c026d3",
    badge: "Game Launcher",
    launchUri: "goggalaxy://",
    defaultExecutablePaths: {
      WINDOWS: "C:\\Program Files (x86)\\GOG Galaxy\\GalaxyClient.exe",
      MACOS: "/Applications/GOG Galaxy.app",
    },
    defaultSavePaths: {},
  },
  {
    slug: "geforce-now",
    title: "NVIDIA GeForce NOW",
    category: "WEB_CLOUD",
    platform: "WEB",
    description:
      "Stream your owned PC games instantly in any browser on any device without installing anything locally.",
    accentColor: "#84cc16",
    badge: "Cloud Streaming",
    launchUri: "https://play.geforcenow.com",
    defaultExecutablePaths: {},
    defaultSavePaths: {},
  },
  {
    slug: "xbox-cloud-gaming",
    title: "Xbox Cloud Gaming",
    category: "WEB_CLOUD",
    platform: "WEB",
    description:
      "Play Game Pass & cloud-enabled titles straight from your browser with instant cross-device handoff.",
    accentColor: "#10b981",
    badge: "Cloud Streaming",
    launchUri: "https://www.xbox.com/play",
    defaultExecutablePaths: {},
    defaultSavePaths: {},
  },
];
