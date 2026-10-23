import { BookOpen, CalendarDays, GraduationCap, House, Search, Settings } from '@lucide/vue'

export type TabKey = 'home' | 'calendar' | 'makeup' | 'search' | 'subjects' | 'settings'

export const NAV: Array<{ value: TabKey; label: string; icon: unknown }> = [
  { value: 'home', label: 'Hôm nay', icon: House },
  { value: 'calendar', label: 'Lịch', icon: CalendarDays },
  { value: 'search', label: 'Tìm', icon: Search },
  { value: 'subjects', label: 'Môn học', icon: BookOpen },
  { value: 'settings', label: 'Cài đặt', icon: Settings },
]

export const MAKEUP_NAV = { value: 'makeup' as const, label: 'Học bù', icon: GraduationCap }
