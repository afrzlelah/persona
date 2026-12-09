export type CalendarEventSummary = {
  id: string;
  summary?: string;
  location?: string;
  description?: string;
  start?: { date?: string; dateTime?: string };
  end?: { date?: string; dateTime?: string };
  htmlLink?: string;
  status?: string;
};

export type TodayDueCard = {
  id: string;
  question: string;
  note?: { title?: string; subject?: string } | null;
};

export type TodayData = {
  events: CalendarEventSummary[];
  deadlines: CalendarEventSummary[];
  relearnDue: TodayDueCard[];
  fetchedAt: number;
};
