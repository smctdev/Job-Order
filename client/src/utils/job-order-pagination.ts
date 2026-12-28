export const JOB_ORDER_FIRST_PAGE_ITEMS = 12;
export const JOB_ORDER_SUBSEQUENT_PAGE_ITEMS = 22;
/** @deprecated use JOB_ORDER_FIRST_PAGE_ITEMS / JOB_ORDER_SUBSEQUENT_PAGE_ITEMS instead. */
export const JOB_ORDER_ITEMS_PER_PAGE = JOB_ORDER_FIRST_PAGE_ITEMS;

export const getJobOrderPageRange = (
  page: number,
): { start: number; end: number } => {
  if (page <= 0) {
    return { start: 0, end: JOB_ORDER_FIRST_PAGE_ITEMS };
  }
  const start =
    JOB_ORDER_FIRST_PAGE_ITEMS +
    (page - 1) * JOB_ORDER_SUBSEQUENT_PAGE_ITEMS;
  return { start, end: start + JOB_ORDER_SUBSEQUENT_PAGE_ITEMS };
};

export const getPrintPageCountForItems = (maxItems: number): number => {
  if (maxItems <= JOB_ORDER_FIRST_PAGE_ITEMS) return 1;
  const remaining = maxItems - JOB_ORDER_FIRST_PAGE_ITEMS;
  return 1 + Math.ceil(remaining / JOB_ORDER_SUBSEQUENT_PAGE_ITEMS);
};

export const getJobOrderPrintPageCount = (
  data?: Record<string, any>,
): number => {
  const jobs =
    data?.job_order_details?.filter(
      (item: any) => item.type === "job_request",
    ) || [];
  const parts =
    data?.job_order_details?.filter(
      (item: any) => item.type === "parts_replacement",
    ) || [];
  const diagnosisCount = data?.job_order_diagnosis?.length || 0;
  return buildTrimotorsPages(diagnosisCount, jobs.length, parts.length).length;
};

export const getMotorsPrintPageCount = (
  jobsCount: number,
  partsCount: number,
): number => {
  return getPrintPageCountForItems(Math.max(jobsCount, partsCount));
};

const TM_JOB_OVERHEAD = 2;
const TM_FOOTER = 6;
const TM_DIAG_OVERHEAD = 1;

const TM_FIRST_PAGE_UNITS =
  JOB_ORDER_FIRST_PAGE_ITEMS + TM_JOB_OVERHEAD + TM_FOOTER; // 20 units (~480px)
const TM_NEXT_PAGE_UNITS =
  JOB_ORDER_SUBSEQUENT_PAGE_ITEMS + TM_JOB_OVERHEAD + TM_FOOTER; // 30 units (~480px without customer grid)

export type TrimotorsPage = {
  ngStart: number;
  ngEnd: number;
  jobStart: number;
  jobEnd: number;
};

export const buildTrimotorsPages = (
  ngCount: number,
  jobCount: number,
  partsCount: number,
  _jobs?: any[],
  _parts?: any[],
): TrimotorsPage[] => {
  let ngLeft = Math.ceil(ngCount / 2);
  let jobLeft = Math.max(jobCount, partsCount);
  let ngPos = 0;
  let jobPos = 0;
  const pages: TrimotorsPage[] = [];

  do {
    let budget = pages.length === 0 ? TM_FIRST_PAGE_UNITS : TM_NEXT_PAGE_UNITS;

    if (pages.length === 0 && ngLeft === 0) {
      budget -= 2;
    }

    let ngTake = 0;
    if (ngLeft > 0) {
      budget -= TM_DIAG_OVERHEAD;
      ngTake = Math.max(1, Math.min(ngLeft, budget));
      budget -= ngTake;
    }

    let jobTake = 0;
    if (ngLeft - ngTake === 0 && jobLeft > 0) {
      if (budget >= TM_JOB_OVERHEAD + 1) {
        budget -= TM_JOB_OVERHEAD;
        jobTake = Math.min(jobLeft, budget);
        budget -= jobTake;
      }
    }

    const isDoneWithItems = ngLeft - ngTake === 0 && jobLeft - jobTake === 0;

    if (isDoneWithItems && budget < TM_FOOTER) {
      if (jobTake > 1) {
        jobTake -= 1;
      } else if (ngTake > 1 && jobTake === 0) {
        ngTake -= 1;
      }
    }

    pages.push({
      ngStart: ngPos,
      ngEnd: ngPos + ngTake,
      jobStart: jobPos,
      jobEnd: jobPos + jobTake,
    });

    ngPos += ngTake;
    ngLeft -= ngTake;
    jobPos += jobTake;
    jobLeft -= jobTake;
  } while (ngLeft > 0 || jobLeft > 0);

  return pages;
};