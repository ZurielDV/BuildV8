export interface Profile {
  id: string;
  username: string;
  avatar_url: string | null;
  bio: string | null;
  is_admin: boolean;
  created_at: string;
}

export interface Category {
  id: number;
  slug: string;
  name: string;
  icon: string;
  sort_order: number;
}

export type SoftwareStatus = 'pending' | 'approved' | 'rejected';

export interface Software {
  id: string;
  name: string;
  version: string;
  summary: string;
  description: string | null;
  changelog: string | null;
  category_id: number;
  os: string[];
  licence: string;
  homepage: string | null;
  tags: string[];
  file_path: string;
  file_name: string;
  file_size: number;
  sha256: string;
  screenshot_urls: string[];
  icon_url: string | null;
  uploader_id: string;
  group_id: string | null;
  status: SoftwareStatus;
  reject_reason: string | null;
  download_count: number;
  rating_avg: number;
  rating_count: number;
  is_editors_pick: boolean;
  created_at: string;
  updated_at: string;
  categories?: Pick<Category, 'slug' | 'name' | 'icon'> | null;
  profiles?: Pick<Profile, 'username'> | null;
}

export interface Group {
  id: string;
  slug: string;
  name: string;
  description: string | null;
  icon_url: string | null;
  is_private: boolean;
  owner_id: string;
  created_at: string;
}

export type GroupRole = 'owner' | 'admin' | 'member';

export interface GroupMember {
  group_id: string;
  user_id: string;
  role: GroupRole;
  joined_at: string;
  profiles?: Pick<Profile, 'username' | 'avatar_url'> | null;
}

export interface Discussion {
  id: string;
  group_id: string;
  author_id: string;
  title: string;
  body: string;
  is_pinned: boolean;
  is_locked: boolean;
  reply_count: number;
  last_reply_at: string;
  created_at: string;
  profiles?: Pick<Profile, 'username' | 'avatar_url'> | null;
}

export interface Reply {
  id: string;
  discussion_id: string;
  author_id: string;
  body: string;
  created_at: string;
  profiles?: Pick<Profile, 'username' | 'avatar_url'> | null;
}

export interface Comment {
  id: string;
  software_id: string;
  author_id: string;
  body: string;
  created_at: string;
  profiles?: Pick<Profile, 'username' | 'avatar_url'> | null;
}
