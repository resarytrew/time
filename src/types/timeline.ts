export type Era = 'AD' | 'BC';

export type DateFormatPreset = 'auto' | 'd MMMM yyyy' | 'dd.MM.yyyy' | 'MMMM yyyy' | 'yyyy';

export interface TimelineDate {
  year: number;
  month?: number | null; // 1-12
  day?: number | null; // 1-31
  era: Era;
  hour?: number | null; // 0-23
  minute?: number | null; // 0-59
  formatOverride?: DateFormatPreset | null;
}

export type MediaType = 'image' | 'video' | 'audio';

export interface MediaItem {
  id: string;
  type: MediaType;
  url: string;
  caption: string;
  credit?: string;
  index: number; // Lowest number = primary image for story
}

export interface StoryRequest {
  year: number;
  categoryId?: string;
  span?: number;
  processId?: string;
}

export interface Story {
  /** Base64 Yjs state, omitted from portable exports. */
  textState?: string;
  id: string;
  timelineId: string;
  authorId: string;
  title: string;
  intro: string;
  body: string;
  startDate: TimelineDate;
  endDate: TimelineDate | null;
  sortKey: number;
  categoryId: string;
  processId?: string;
  groupName?: string;
  tags: string[];
  link: string;
  media: MediaItem[];
}

export interface Category {
  id: string;
  title: string;
  color: string;
  description?: string;
}

export interface HistoricalProcess {
  id: string;
  title: string;
  startDate: TimelineDate;
  endDate: TimelineDate;
  description: string;
  categoryId: string;
}

export interface Period {
  id: string;
  title: string;
  startDate: TimelineDate;
  endDate: TimelineDate;
  color: string;
  description?: string;
}

export type TimelineLayoutMode = 'standard' | 'categories' | 'colored' | 'duration';
export type ViewMode = '2d' | '3d';
export type OpensAtMode = 'first' | 'last' | 'start' | 'today';
export type PrivacyMode = 'public' | 'unlisted' | 'private';
export type FontChoice = 'manrope' | 'editorial' | 'mono';

export interface TimelineLook {
  viewMode: ViewMode;
  layout: TimelineLayoutMode;
  backgroundColor: string;
  backgroundImage: string;
  primaryColor: string;
  spacing: 'compact' | 'normal' | 'wide';
  zoom: number; // 1 (widest) to 100 (closest)
  panel3dAngle: number; // 35..75 degrees
  panel3dDepth: number; // 0.6..1.5
}

export interface TimelineSettings {
  language: 'ru' | 'en';
  fontFamily: FontChoice;
  dateFormat: DateFormatPreset;
  showMinimap: boolean;
  showZoomControls: boolean;
  showSearch: boolean;
  show3dButton: boolean;
  classicEditor: boolean;
}

export interface TimelineData {
  /** Absent in legacy JSON with negative historical year bounds. */
  timeSystem?: 'astronomical-v1';
  id: string;
  ownerId: string;
  ownerName: string;
  title: string;
  intro: string;
  about: string;
  introImage: string;
  opensAt: OpensAtMode;
  startYear: number;
  endYear: number;
  privacy: PrivacyMode;
  groupEditEnabled: boolean;
  look: TimelineLook;
  settings: TimelineSettings;
  categories: Category[];
  periods: Period[];
  processes: HistoricalProcess[];
  stories: Story[];
  isDemo?: boolean;
}

export interface TimelineEditorMember {
  uid: string;
  displayName: string;
  role: 'editor';
  joinedWithCode: string;
  joinedAt?: unknown;
}

export type EditorTab =
  | 'stories'
  | 'details'
  | 'look'
  | 'categories'
  | 'processes'
  | 'periods'
  | 'share'
  | 'settings';
