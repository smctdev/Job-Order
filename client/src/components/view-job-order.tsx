"use client";

import { useLayoutEffect, useRef, useState } from "react";
import phpCurrency from "@/utils/phpCurrency";
import { EmptyItem } from "./empty-item";
import { Wrench } from "lucide-react";
import formatDate from "@/utils/format-date";
import { motorsdiagnosisItems } from "@/constants/motors-diagnosis";
import { trimotorsdiagnosisItems } from "@/constants/trimotors-diagnosis";
import {
  buildTrimotorsPages,
  TrimotorsPage,
} from "@/utils/job-order-pagination";

interface PreviewJobOrderProps {
  data?: Record<string, any>;
  isReprint?: boolean;
}

const ViewJobOrder = ({ data, isReprint = false }: PreviewJobOrderProps) => {
  const allJobs =
    data?.job_order_details?.filter(
      (item: any) => item.type === "job_request",
    ) || [];
  const allParts =
    data?.job_order_details?.filter(
      (item: any) => item.type === "parts_replacement",
    ) || [];
  const diagnosisItems: any[] = data?.job_order_diagnosis || [];

  const fallbackPages = buildTrimotorsPages(
    diagnosisItems.length,
    allJobs.length,
    allParts.length,
  );
  const [measuredPages, setMeasuredPages] = useState<TrimotorsPage[] | null>(
    null,
  );
  const measureRef = useRef<HTMLDivElement>(null);

  const totalNgPairs = Math.ceil(diagnosisItems.length / 2);
  const totalJobRows = Math.max(allJobs.length, allParts.length);

  useLayoutEffect(() => {
    if (!isReprint || !measureRef.current) {
      setMeasuredPages(null);
      return;
    }

    const root = measureRef.current;
    const MAX_PAGE_HEIGHT = 766;

    const firstHeaderH =
      root.querySelector<HTMLElement>("[data-measure='first-header']")
        ?.offsetHeight ?? 185;
    const contHeaderH =
      root.querySelector<HTMLElement>("[data-measure='cont-header']")
        ?.offsetHeight ?? 44;
    const okBannerH =
      root.querySelector<HTMLElement>("[data-measure='diag-ok']")
        ?.offsetHeight ?? 36;
    const diagHeadH =
      root.querySelector<HTMLElement>("[data-measure='diag-head']")
        ?.offsetHeight ?? 20;
    const jobHeadH =
      root.querySelector<HTMLElement>("[data-measure='job-head']")
        ?.offsetHeight ?? 34;
    const footerH =
      root.querySelector<HTMLElement>("[data-measure='footer']")
        ?.offsetHeight ?? 155;

    const diagRowHeights = Array.from(
      root.querySelectorAll<HTMLElement>("[data-measure='diag-row']"),
    ).map((el) => el.offsetHeight || 16);

    const jobRowHeights = Array.from(
      root.querySelectorAll<HTMLElement>("[data-measure='job-row']"),
    ).map((el) => el.offsetHeight || 16);

    if (totalNgPairs === 0 && totalJobRows === 0) {
      setMeasuredPages([{ ngStart: 0, ngEnd: 0, jobStart: 0, jobEnd: 0 }]);
      return;
    }

    const computed: TrimotorsPage[] = [];
    let ngCursor = 0;
    let jobCursor = 0;

    while (ngCursor < totalNgPairs || jobCursor < totalJobRows) {
      const isFirst = computed.length === 0;
      let remaining = MAX_PAGE_HEIGHT - (isFirst ? firstHeaderH : contHeaderH);

      if (isFirst && totalNgPairs === 0) {
        remaining -= okBannerH;
      }

      const ngStart = ngCursor;
      let ngEnd = ngCursor;

      if (ngCursor < totalNgPairs) {
        remaining -= diagHeadH;
        while (ngEnd < totalNgPairs) {
          const h = diagRowHeights[ngEnd] ?? 16;
          if (remaining < h && ngEnd > ngStart) break;
          remaining -= h;
          ngEnd++;
        }
        ngCursor = ngEnd;
      }

      const jobStart = jobCursor;
      let jobEnd = jobCursor;

      if (ngCursor === totalNgPairs && jobCursor < totalJobRows) {
        if (remaining >= jobHeadH + (jobRowHeights[jobCursor] ?? 16)) {
          remaining -= jobHeadH;
          while (jobEnd < totalJobRows) {
            const h = jobRowHeights[jobEnd] ?? 16;
            if (remaining < h) break;
            remaining -= h;
            jobEnd++;
          }
          jobCursor = jobEnd;
        }
      }

      const allItemsPlaced =
        ngCursor === totalNgPairs && jobCursor === totalJobRows;

      if (allItemsPlaced && remaining < footerH) {
        if (jobEnd > jobStart + 1) {
          jobEnd -= 1;
          jobCursor = jobEnd;
        } else if (ngEnd > ngStart + 1 && jobStart === jobEnd) {
          ngEnd -= 1;
          ngCursor = ngEnd;
        }
        computed.push({ ngStart, ngEnd, jobStart, jobEnd });
        computed.push({
          ngStart: ngCursor,
          ngEnd: totalNgPairs,
          jobStart: jobCursor,
          jobEnd: totalJobRows,
        });
        break;
      }

      computed.push({ ngStart, ngEnd, jobStart, jobEnd });
    }

    setMeasuredPages(computed);
  }, [isReprint, data, totalNgPairs, totalJobRows]);

  const pages = isReprint && measuredPages ? measuredPages : fallbackPages;
  const totalPages = pages.length;
  const hasNoItems = allJobs.length + allParts.length === 0;

  const getDiagnosisLabel = (title: string): string =>
    [...trimotorsdiagnosisItems, ...motorsdiagnosisItems].find(
      (it) => it.key === title,
    )?.label || "N/A";

  const jobTotal = Number(data?.total_job_request) || 0;
  const partsTotal = Number(data?.total_parts_used) || 0;
  const grandTotal = Number(data?.job_order_details_sum_amount) || 0;
  const WEBSITE_URL =
    typeof window !== "undefined" ? `${window.location.origin}/search` : "";

  const formatCurrency = (amount: number | undefined): string => {
    if (amount === undefined) return "";
    return phpCurrency(amount);
  };

  if (!data) {
    return (
      <EmptyItem
        icon={Wrench}
        title="Browse Job Order"
        description="Failed to load job orders. Please try again later."
      />
    );
  }

  const formatPartDetail = (part: any): string => {
    if (part?.part_brand && part?.part_number) {
      return `${part.part_brand}-${part.part_number}`;
    } else if (part?.part_brand) {
      return part.part_brand;
    } else if (part?.part_number) {
      return `#${part.part_number}`;
    }
    return "";
  };

  const mechanicNames =
    data.assignedMechanics?.map((m: any) => m.name).join(", ") ||
    data.mechanics?.map((m: any) => m.name).join(", ") ||
    "";

  const sheetsToRender = isReprint
    ? pages.map((page, pageIndex) => ({
        page,
        pageIndex,
        isFirstPage: pageIndex === 0,
        isLastPage: pageIndex === totalPages - 1,
      }))
    : [
        {
          page: {
            ngStart: 0,
            ngEnd: Math.ceil(diagnosisItems.length / 2),
            jobStart: 0,
            jobEnd: Math.max(allJobs.length, allParts.length),
          },
          pageIndex: 0,
          isFirstPage: true,
          isLastPage: true,
        },
      ];

  return (
    <>
      {isReprint && (
        <style>{`
          @page {
            size: Letter portrait;
            margin: 0;
          }

          @media print {
            * {
              box-sizing: border-box !important;
              -webkit-print-color-adjust: exact !important;
              print-color-adjust: exact !important;
            }

            [aria-hidden="true"] {
              display: none !important;
            }

            body *:not(:has(.print-sheets-container)):not(.print-sheets-container):not(.print-sheets-container *) {
              display: none !important;
            }

            html,
            body,
            body *:has(.print-sheets-container) {
              position: static !important;
              display: block !important;
              width: 8.5in !important;
              max-width: 8.5in !important;
              min-width: 8.5in !important;
              height: auto !important;
              max-height: none !important;
              min-height: 0 !important;
              margin: 0 !important;
              padding: 0 !important;
              border: none !important;
              transform: none !important;
              overflow: visible !important;
              background: #fff !important;
            }

            .print-sheets-container {
              display: block !important;
              width: 8.5in !important;
              margin: 0 !important;
              padding: 0 !important;
            }

            .print-sheet {
              position: relative !important;
              display: flex !important;
              flex-direction: column !important;
              width: 8.5in !important;
              height: 11in !important;
              margin: 0 !important;
              padding: 0 !important;
              overflow: hidden !important;
              break-after: page;
              page-break-after: always;
            }

            .print-sheet:last-child {
              break-after: auto;
              page-break-after: auto;
            }

            .jo-rotate-wrapper {
              position: relative !important;
              display: flex !important;
              align-items: center !important;
              justify-content: center !important;
              width: 8.5in !important;
              height: 5.5in !important;
              margin: 0 !important;
              padding: 0 !important;
              overflow: hidden !important;
              break-inside: avoid;
              page-break-inside: avoid;
            }

            .jo-rotate-wrapper:first-child {
              border-bottom: 1px dashed #000 !important;
            }

            .jo-rotate-content {
              position: relative !important;
              top: auto !important;
              left: auto !important;
              flex-shrink: 0 !important;
              width: 5.1in !important;
              min-width: 5.1in !important;
              max-width: 5.1in !important;
              height: 8.1in !important;
              min-height: 8.1in !important;
              max-height: 8.1in !important;
              margin: 0 !important;
              transform: rotate(90deg) !important;
              transform-origin: center center !important;
            }
          }

          .break-words {
            word-wrap: break-word;
            word-break: break-word;
            overflow-wrap: break-word;
            white-space: normal;
          }

          .whitespace-nowrap {
            white-space: nowrap;
          }

          .break-inside-avoid {
            break-inside: avoid;
            page-break-inside: avoid;
          }
        `}</style>
      )}

      {isReprint && (
        <div
          ref={measureRef}
          aria-hidden="true"
          className="p-1 font-sans bg-white text-black leading-tight box-border pointer-events-none"
          style={{
            position: "fixed",
            left: "-9999px",
            top: 0,
            width: "5.1in",
            fontSize: "7.5pt",
            lineHeight: "1.15",
            visibility: "hidden",
          }}
        >
          <div data-measure="first-header">
            <div className="flex flex-col justify-center items-center mb-0.5 w-full">
              <div className="flex justify-between items-center w-full">
                <div className="flex-1 font-bold text-[9px]">
                  {data.transaction_code}
                </div>
                <div className="h-10 w-24" />
                <div className="flex-1 flex justify-end items-center">
                  <h3 className="text-right font-bold">
                    {`${data?.customer?.user?.code}-${data.job_order_number || "N/A"}`}
                  </h3>
                </div>
              </div>
              <h2
                className="font-bold border-t border-b border-black py-0.5 my-0.5 text-center w-full"
                style={{ fontSize: "8pt", lineHeight: "1" }}
              >
                VEHICLE CHECKLIST
              </h2>
            </div>
            <div
              className="mb-1 grid grid-cols-2 gap-x-2 gap-y-0.5 w-full"
              style={{ fontSize: "7.5pt", lineHeight: "1" }}
            >
              <div className="flex">
                <span className="font-bold w-28">Date:</span>
                <span className="border-b border-black flex-1">
                  {data.date ? formatDate(new Date(data.date)) : "N/A"}
                </span>
              </div>
              <div className="flex">
                <span className="font-bold w-24">Engine/Frame No.:</span>
                <span className="border-b border-black flex-1">
                  {data.engine_number || "N/A"}
                </span>
              </div>
              <div className="flex">
                <span className="font-bold w-28">Branch Name:</span>
                <span className="border-b border-black flex-1">
                  {data.customer?.user?.name || "N/A"}
                </span>
              </div>
              <div className="flex">
                <span className="font-bold w-24">Mileage:</span>
                <span className="border-b border-black flex-1">
                  {data.mileage || 0} km
                </span>
              </div>
              <div className="flex">
                <span className="font-bold w-28">Customer Name:</span>
                <span className="border-b border-black flex-1">
                  {data.customer?.name || "N/A"}
                </span>
              </div>
              <div className="flex">
                <span className="font-bold w-24">Purchased Date:</span>
                <span className="border-b border-black flex-1">
                  {data.purchase_date
                    ? formatDate(new Date(data.purchase_date))
                    : "N/A"}
                </span>
              </div>
              <div className="flex">
                <span className="font-bold w-28">Contact Number:</span>
                <span className="border-b border-black flex-1">
                  {data.customer?.contact_number || "N/A"}
                </span>
              </div>
              <div className="flex">
                <span className="font-bold w-24">Estimated Repair Time:</span>
                <span className="border-b border-black flex-1">
                  {data.estimated_repair_time || "N/A"}
                </span>
              </div>
              <div className="flex">
                <span className="font-bold w-28">Model:</span>
                <span className="border-b border-black flex-1">
                  {data.model || "N/A"}
                </span>
              </div>
              <div className="flex">
                <span className="font-bold w-24">Repair Start Time:</span>
                <span className="border-b border-black flex-1">
                  {data.repair_start || "N/A"}
                </span>
              </div>
              <div className="flex">
                <span className="font-bold w-28">Address:</span>
                <span className="border-b border-black flex-1">
                  {data.customer?.address || "N/A"}
                </span>
              </div>
              <div className="flex">
                <span className="font-bold w-24">Repair End Time:</span>
                <span className="border-b border-black flex-1">
                  {data.repair_end || "N/A"}
                </span>
              </div>
              <div className="flex">
                <span className="font-bold w-28">Category:</span>
                <span className="border-b border-black flex-1">
                  {data.category || "N/A"}
                </span>
              </div>
              <div className="flex">
                <span className="font-bold w-24">Mechanic Name:</span>
                <span className="border-b border-black flex-1">
                  {mechanicNames}
                </span>
              </div>
              <div className="flex">
                <span className="font-bold w-28">Dealers Name:</span>
                <span className="border-b border-black flex-1">
                  {data.dealers_name || "N/A"}
                </span>
              </div>
            </div>
          </div>

          <div data-measure="cont-header">
            <div className="flex justify-between items-center mb-0.5 w-full">
              <div className="flex-1 font-bold text-[9px]">
                {data.transaction_code}
              </div>
              <div className="h-10 w-24" />
              <div className="flex-1" />
            </div>
          </div>

          <div data-measure="diag-ok" className="mb-1 text-xs w-full">
            <h3 className="font-bold text-center border-[0.1px] border-black py-0.5 text-[7.5pt]">
              MOTORCYCLE&apos;S DIAGNOSIS
            </h3>
            <div className="border-[0.1px] border-black p-1 text-center">
              <p className="font-semibold">All diagnosis are OK</p>
            </div>
          </div>

          <div data-measure="diag-head" className="mb-1 text-xs w-full">
            <h3 className="font-bold text-center border-[0.1px] border-black py-0.5 text-[7.5pt]">
              MOTORCYCLE&apos;S DIAGNOSIS
            </h3>
          </div>
          <table
            className="w-full border-collapse"
            style={{ fontSize: "7pt", lineHeight: "1" }}
          >
            <tbody>
              {Array.from({ length: totalNgPairs }).map((_, pairIdx) => {
                const a = diagnosisItems[pairIdx * 2];
                const b = diagnosisItems[pairIdx * 2 + 1];
                return (
                  <tr key={pairIdx} data-measure="diag-row">
                    <td className="border-[0.1px] border-black p-px w-[19%]">
                      {a ? getDiagnosisLabel(a.title) : ""}
                    </td>
                    <td className="border-[0.1px] border-black p-px w-[31%]">
                      {a &&
                        `${a.status?.toUpperCase() || "N/A"}${a.remarks ? ` - ${a.remarks}` : ""}`}
                    </td>
                    <td className="border-[0.1px] border-black p-px w-[19%]">
                      {b ? getDiagnosisLabel(b.title) : ""}
                    </td>
                    <td className="border-[0.1px] border-black p-px w-[31%]">
                      {b &&
                        `${b.status?.toUpperCase() || "N/A"}${b.remarks ? ` - ${b.remarks}` : ""}`}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>

          <div
            data-measure="job-head"
            style={{ fontSize: "7pt", lineHeight: "1" }}
          >
            <h3 className="font-bold text-center border-[0.1px] border-black py-0.5 text-[6.5pt]">
              JOB ORDER
            </h3>
            <div className="flex gap-1 w-full">
              <div className="w-[42%] border-[0.1px] border-black p-px text-[6.5pt]">
                Specific Job(s) Request
              </div>
              <div className="w-[58%] border-[0.1px] border-black p-px text-[7.5pt]">
                Parts Used
              </div>
            </div>
          </div>

          {Array.from({ length: totalJobRows }).map((_, i) => {
            const job = allJobs[i];
            const part = allParts[i];
            const jobLabel = job?.category || "";
            const jobBrand =
              job?.part_brand?.toLowerCase() !== "n/a"
                ? ` - ${job?.part_brand || ""}`
                : "";
            const partDetail = part ? formatPartDetail(part) : "";

            return (
              <div key={i} data-measure="job-row" className="flex gap-1 w-full">
                <table
                  className="w-[42%] border-collapse"
                  style={{ fontSize: "7pt", lineHeight: "1" }}
                >
                  <tbody>
                    <tr>
                      <td
                        className="border-[0.1px] border-black align-top"
                        style={{ padding: "1px 3px" }}
                      >
                        <span className="text-[7.5pt] leading-[1.2] block">
                          {job ? `✓ ${jobLabel}${jobBrand}` : "\u00A0"}
                        </span>
                      </td>
                      <td
                        className="border-[0.1px] border-black w-12 whitespace-nowrap"
                        style={{ padding: "1px 3px" }}
                      >
                        <span className="text-[7.5pt]">
                          {job ? formatCurrency(job.amount) : ""}
                        </span>
                      </td>
                    </tr>
                  </tbody>
                </table>
                <table
                  className="w-[58%] border-collapse"
                  style={{
                    fontSize: "6pt",
                    lineHeight: "1",
                    tableLayout: "fixed",
                  }}
                >
                  <colgroup>
                    <col style={{ width: "27%" }} />
                    <col style={{ width: "9%" }} />
                    <col style={{ width: "42%" }} />
                    <col style={{ width: "22%" }} />
                  </colgroup>
                  <tbody>
                    <tr>
                      <td
                        className="border-[0.1px] border-black align-top"
                        style={{ padding: "1px 3px" }}
                      >
                        <span className="text-[7.5pt] leading-[1.2] block">
                          {part ? `✓ ${part.category}` : "\u00A0"}
                        </span>
                      </td>
                      <td
                        className="border-[0.1px] border-black text-center"
                        style={{ padding: "1px 3px" }}
                      >
                        <span className="text-[7.5pt]">
                          {part?.quantity || ""}
                        </span>
                      </td>
                      <td
                        className="border-[0.1px] border-black align-top overflow-hidden"
                        style={{ padding: "1px 3px" }}
                      >
                        <span className="text-[7.5pt] leading-[1.2] block">
                          {partDetail}
                        </span>
                      </td>
                      <td
                        className="border-[0.1px] border-black whitespace-nowrap"
                        style={{ padding: "1px 3px" }}
                      >
                        <span className="text-[7.5pt]">
                          {part ? formatCurrency(part.amount) : ""}
                        </span>
                      </td>
                    </tr>
                  </tbody>
                </table>
              </div>
            );
          })}

          <div data-measure="footer" className="w-full">
            <div className="border-b border-black p-0.5 text-[7.5pt]">
              Total
            </div>
            <div
              className="border-[0.1px] border-black py-0.5"
              style={{ fontSize: "10pt" }}
            >
              Grand Total: {phpCurrency(grandTotal)}
            </div>
            <div className="py-1 w-full">
              Your Next Service Schedule is: N/A
            </div>
            <div className="flex mt-1 w-full">
              <span className="font-bold mr-2">General Remarks:</span>
              <span className="underline flex-1">
                {data.general_remarks || "N/A"}
              </span>
            </div>
            <div
              className="mt-0.5 grid grid-cols-3 gap-2 w-full"
              style={{ fontSize: "7.5pt", lineHeight: "1" }}
            >
              <div className="p-0.5">
                <div className="h-4" />
                <p className="mb-2">Prepared by:</p>
                <p>{data.service_advisor || "N/A"}</p>
                <p style={{ fontSize: "7pt" }}>(Signature Over Printed Name)</p>
                <p style={{ fontSize: "7pt" }}>Salesrep/Service Advisor</p>
              </div>
            </div>
            <div className="flex mt-2 w-full" style={{ fontSize: "8pt" }}>
              Receipt #:
            </div>
            <div className="flex mt-1 w-full" style={{ fontSize: "8pt" }}>
              Cashier&apos;s Signature:
            </div>
            {data.reason_for_cancellation && (
              <p className="mt-0.5 text-center" style={{ fontSize: "8pt" }}>
                {data.reason_for_cancellation}
              </p>
            )}
          </div>
        </div>
      )}

      <div className={isReprint ? "print-sheets-container w-full" : "w-full"}>
        {sheetsToRender.map(({ page, pageIndex, isFirstPage, isLastPage }) => {
          const showJobTable =
            !isReprint ||
            page.jobEnd > page.jobStart ||
            (isLastPage && hasNoItems);

          const filteredJobs = isReprint
            ? allJobs.slice(page.jobStart, page.jobEnd)
            : allJobs;
          const filteredParts = isReprint
            ? allParts.slice(page.jobStart, page.jobEnd)
            : allParts;
          const maxItems = Math.max(filteredJobs.length, filteredParts.length);

          return (
            <div
              key={`sheet_${pageIndex}`}
              className={isReprint ? "print-sheet" : "w-full"}
            >
              {Array.from({ length: isReprint ? 2 : 1 }).map((_, copyIndex) => (
                <div
                  key={`copy_${copyIndex}`}
                  className={`jo-rotate-wrapper ${!isReprint ? "w-full" : ""}`}
                >
                  <div
                    className="jo-rotate-content p-1 font-sans bg-white border border-black text-black leading-tight box-border relative w-full"
                    style={
                      isReprint
                        ? {
                            fontSize: "7.5pt",
                            lineHeight: "1.15",
                            overflow: "hidden",
                          }
                        : { width: "100%" }
                    }
                  >
                    <div className="flex flex-col justify-center items-center mb-0.5 w-full">
                      <div className="flex justify-between items-center w-full">
                        <div className="flex-1 font-bold text-[9px]">
                          {data.transaction_code}
                        </div>
                        <img
                          src="/smct-header.jpg"
                          alt="Company Logo"
                          className="h-10 w-auto"
                        />
                        <div className="flex-1 flex justify-end items-center">
                          <h3 className="text-right font-bold">
                            {`${data?.customer?.user?.code}-${data.job_order_number || "N/A"}`}
                          </h3>
                        </div>
                      </div>

                      {isFirstPage && (
                        <h2
                          className="font-bold border-t border-b border-black py-0.5 my-0.5 text-center w-full"
                          style={
                            isReprint
                              ? { fontSize: "8pt", lineHeight: "1" }
                              : {}
                          }
                        >
                          VEHICLE CHECKLIST
                        </h2>
                      )}
                    </div>

                    {isFirstPage && (
                      <div
                        className="mb-1 grid grid-cols-2 gap-x-2 gap-y-0.5 w-full"
                        style={{
                          fontSize: isReprint ? "7.5pt" : "9pt",
                          lineHeight: "1",
                        }}
                      >
                        <div className="flex">
                          <span className="font-bold w-28">Date:</span>
                          <span className="border-b border-black flex-1">
                            {data.date
                              ? formatDate(new Date(data.date))
                              : "N/A"}
                          </span>
                        </div>
                        <div className="flex">
                          <span className="font-bold w-24">
                            Engine/Frame No.:
                          </span>
                          <span className="border-b border-black flex-1">
                            {data.engine_number || "N/A"}
                          </span>
                        </div>
                        <div className="flex">
                          <span className="font-bold w-28">Branch Name:</span>
                          <span className="border-b border-black flex-1">
                            {data.customer?.user?.name || "N/A"}
                          </span>
                        </div>
                        <div className="flex">
                          <span className="font-bold w-24">Mileage:</span>
                          <span className="border-b border-black flex-1">
                            {data.mileage || 0} km
                          </span>
                        </div>
                        <div className="flex">
                          <span className="font-bold w-28">Customer Name:</span>
                          <span className="border-b border-black flex-1">
                            {data.customer?.name || "N/A"}
                          </span>
                        </div>
                        <div className="flex">
                          <span className="font-bold w-24">
                            Purchased Date:
                          </span>
                          <span className="border-b border-black flex-1">
                            {data.purchase_date
                              ? formatDate(new Date(data.purchase_date))
                              : "N/A"}
                          </span>
                        </div>
                        <div className="flex">
                          <span className="font-bold w-28">
                            Contact Number:
                          </span>
                          <span className="border-b border-black flex-1">
                            {data.customer?.contact_number || "N/A"}
                          </span>
                        </div>
                        <div className="flex">
                          <span className="font-bold w-24">
                            Estimated Repair Time:
                          </span>
                          <span className="border-b border-black flex-1">
                            {data.estimated_repair_time || "N/A"}
                          </span>
                        </div>
                        <div className="flex">
                          <span className="font-bold w-28">Model:</span>
                          <span className="border-b border-black flex-1">
                            {data.model || "N/A"}
                          </span>
                        </div>
                        <div className="flex">
                          <span className="font-bold w-24">
                            Repair Start Time:
                          </span>
                          <span className="border-b border-black flex-1">
                            {data.repair_start || "N/A"}
                          </span>
                        </div>
                        <div className="flex">
                          <span className="font-bold w-28">Address:</span>
                          <span className="border-b border-black flex-1">
                            {data.customer?.address || "N/A"}
                          </span>
                        </div>
                        <div className="flex">
                          <span className="font-bold w-24">
                            Repair End Time:
                          </span>
                          <span className="border-b border-black flex-1">
                            {data.repair_end || "N/A"}
                          </span>
                        </div>
                        <div className="flex">
                          <span className="font-bold w-28">Category:</span>
                          <span className="border-b border-black flex-1">
                            {data.category || "N/A"}
                          </span>
                        </div>
                        <div className="flex">
                          <span className="font-bold w-24">Mechanic Name:</span>
                          <span className="border-b border-black flex-1">
                            {mechanicNames}
                          </span>
                        </div>
                        <div className="flex">
                          <span className="font-bold w-28">Dealers Name:</span>
                          <span className="border-b border-black flex-1">
                            {data.dealers_name || "N/A"}
                          </span>
                        </div>
                      </div>
                    )}

                    {!isReprint ? (
                      <div className="mb-1 text-xs w-full">
                        <h3 className="font-bold text-center border-[0.1px] border-black py-0.5 bg-gray-100 text-[7.5pt]">
                          MOTORCYCLE&apos;S DIAGNOSIS
                        </h3>

                        {data?.job_order_diagnosis?.length > 0 ? (
                          <table
                            className="w-full border-collapse border-[0.1px] border-black my-0"
                            style={{ fontSize: "9pt", lineHeight: "1" }}
                          >
                            <thead>
                              <tr className="bg-gray-40">
                                <th className="border-[0.1px] border-black p-0.5 text-left">
                                  Diagnosis Item
                                </th>
                                <th className="border-[0.1px] border-black p-0.5 text-center">
                                  Status
                                </th>
                                <th className="border-[0.1px] border-black p-0.5 text-left">
                                  Remarks
                                </th>
                              </tr>
                            </thead>
                            <tbody>
                              {data?.job_order_diagnosis?.map(
                                (item: {
                                  id: number;
                                  title: string;
                                  status: string;
                                  remarks: string;
                                }) => (
                                  <tr key={item.id}>
                                    <td className="border-[0.1px] border-black p-px w-1/3">
                                      {getDiagnosisLabel(item.title)}
                                    </td>
                                    <td className="border-[0.1px] border-black p-px text-center font-bold text-red-600 w-1/3">
                                      {item?.status?.toUpperCase() || "N/A"}
                                    </td>
                                    <td className="border-[0.1px] border-black p-px w-1/3">
                                      {item.remarks || "N/A"}
                                    </td>
                                  </tr>
                                ),
                              )}
                            </tbody>
                          </table>
                        ) : (
                          <div className="border-[0.1px] border-black p-1 text-center">
                            <p className="font-semibold">
                              All diagnosis are OK
                            </p>
                          </div>
                        )}
                      </div>
                    ) : (
                      <>
                        {isFirstPage && diagnosisItems.length === 0 && (
                          <div className="mb-1 text-xs w-full">
                            <h3 className="font-bold text-center border-[0.1px] border-black py-0.5 bg-gray-100 text-[7.5pt]">
                              MOTORCYCLE&apos;S DIAGNOSIS
                            </h3>
                            <div className="border-[0.1px] border-black p-1 text-center">
                              <p className="font-semibold">
                                All diagnosis are OK
                              </p>
                            </div>
                          </div>
                        )}

                        {page.ngEnd > page.ngStart &&
                          (() => {
                            const slice = diagnosisItems.slice(
                              page.ngStart * 2,
                              page.ngEnd * 2,
                            );
                            const pairs: any[][] = [];
                            for (let i = 0; i < slice.length; i += 2) {
                              pairs.push(slice.slice(i, i + 2));
                            }

                            const renderCells = (item?: any) => (
                              <>
                                <td className="border-[0.1px] border-black p-px w-[19%]">
                                  {item ? getDiagnosisLabel(item.title) : ""}
                                </td>
                                <td className="border-[0.1px] border-black p-px w-[31%]">
                                  {item && (
                                    <>
                                      <b className="text-red-600 text-center">
                                        {item.status?.toUpperCase() || "N/A"}
                                      </b>
                                      {item.remarks ? ` - ${item.remarks}` : ""}
                                    </>
                                  )}
                                </td>
                              </>
                            );

                            return (
                              <div className="mb-1 text-xs w-full">
                                <h3 className="font-bold text-center border-[0.1px] border-black py-0.5 bg-gray-100 text-[7.5pt]">
                                  MOTORCYCLE&apos;S DIAGNOSIS
                                  {isFirstPage ? "" : " (continued)"}
                                </h3>
                                <table
                                  className="w-full border-collapse border-[0.1px] border-black my-0"
                                  style={{ fontSize: "7pt", lineHeight: "1" }}
                                >
                                  <tbody>
                                    {pairs.map((pair, idx) => (
                                      <tr key={idx}>
                                        {renderCells(pair[0])}
                                        {renderCells(pair[1])}
                                      </tr>
                                    ))}
                                  </tbody>
                                </table>
                              </div>
                            );
                          })()}
                      </>
                    )}

                    {showJobTable && (
                      <div
                        className="mb-0.5 text-xs w-full"
                        style={
                          isReprint ? { fontSize: "7pt", lineHeight: "1" } : {}
                        }
                      >
                        <h3 className="font-bold text-center border-[0.1px] border-black py-0.5 bg-gray-100 text-[6.5pt]">
                          JOB ORDER
                        </h3>
                        <div className="flex gap-1 w-full">
                          <table
                            className="w-[42%] border-collapse border-[0.1px] border-black"
                            style={{
                              fontSize: isReprint ? "7pt" : "9pt",
                              lineHeight: "1",
                            }}
                          >
                            <thead>
                              <tr>
                                <th className="border-[0.1px] border-black p-px text-left text-[6.5pt]">
                                  Specific Job(s) Request
                                </th>
                                <th className="border-[0.1px] border-black p-px text-center w-12 text-[6.5pt] whitespace-nowrap">
                                  Amount
                                </th>
                              </tr>
                            </thead>
                            <tbody>
                              {Array.from({ length: maxItems }).map((_, i) => {
                                const job = filteredJobs[i];
                                if (job) {
                                  const jobLabel = job.category || "";
                                  const jobBrand =
                                    job.part_brand?.toLowerCase() !== "n/a"
                                      ? ` - ${job.part_brand}`
                                      : "";

                                  return (
                                    <tr
                                      key={`job_${i}`}
                                      className="break-inside-avoid"
                                    >
                                      <td
                                        className="border-[0.1px] border-black align-top"
                                        style={{ padding: "1px 3px" }}
                                      >
                                        <span className="text-[7.5pt] leading-[1.2] block">
                                          ✓ {jobLabel}
                                          {jobBrand}
                                        </span>
                                      </td>
                                      <td
                                        className="border-[0.1px] border-black text-left align-top whitespace-nowrap"
                                        style={{ padding: "1px 3px" }}
                                      >
                                        <span className="text-[7.5pt]">
                                          {formatCurrency(job.amount)}
                                        </span>
                                      </td>
                                    </tr>
                                  );
                                }
                                return (
                                  <tr
                                    key={`job_empty_${i}`}
                                    className="break-inside-avoid"
                                  >
                                    <td
                                      className="border-[0.1px] border-black"
                                      style={{
                                        padding: "1px 3px",
                                        height: "14px",
                                      }}
                                    />
                                    <td
                                      className="border-[0.1px] border-black"
                                      style={{
                                        padding: "1px 3px",
                                        height: "14px",
                                      }}
                                    />
                                  </tr>
                                );
                              })}

                              {isLastPage && (
                                <tr key="job_totals">
                                  <td className="border-b border-black p-0.5 font-semibold text-[7.5pt]">
                                    Total Labor Cost:
                                  </td>
                                  <td className="border-b border-black p-0.5 font-semibold text-[7.5pt] whitespace-nowrap">
                                    {phpCurrency(jobTotal)}
                                  </td>
                                </tr>
                              )}
                            </tbody>
                          </table>

                          <table
                            className="w-[58%] border-collapse border-[0.1px] border-black"
                            style={{
                              fontSize: isReprint ? "6pt" : "9pt",
                              lineHeight: "1",
                              tableLayout: "fixed",
                            }}
                          >
                            <colgroup>
                              <col style={{ width: "27%" }} />
                              <col style={{ width: "9%" }} />
                              <col style={{ width: "42%" }} />
                              <col style={{ width: "22%" }} />
                            </colgroup>
                            <thead>
                              <tr>
                                <th className="border-[0.1px] border-black p-px text-left text-[7.5pt]">
                                  Parts Used
                                </th>
                                <th className="border-[0.1px] border-black p-px text-center text-[7.5pt] whitespace-nowrap">
                                  Qty
                                </th>
                                <th className="border-[0.1px] border-black p-px text-left text-[7.5pt]">
                                  Brand / Part No.
                                </th>
                                <th className="border-[0.1px] border-black p-px text-center text-[7.5pt] whitespace-nowrap">
                                  Amount
                                </th>
                              </tr>
                            </thead>
                            <tbody>
                              {Array.from({ length: maxItems }).map((_, i) => {
                                const part = filteredParts[i];
                                if (part) {
                                  const partDetail = formatPartDetail(part);
                                  return (
                                    <tr
                                      key={`part_${i}`}
                                      className="break-inside-avoid"
                                    >
                                      <td
                                        className="border-[0.1px] border-black align-top"
                                        style={{ padding: "1px 3px" }}
                                      >
                                        <span className="text-[7.5pt] leading-[1.2] block">
                                          ✓ {part.category}
                                        </span>
                                      </td>
                                      <td
                                        className="border-[0.1px] border-black text-center align-top whitespace-nowrap"
                                        style={{ padding: "1px 3px" }}
                                      >
                                        <span className="text-[7.5pt]">
                                          {part?.quantity || ""}
                                        </span>
                                      </td>
                                      <td
                                        className="border-[0.1px] border-black text-left align-top overflow-hidden"
                                        style={{ padding: "1px 3px" }}
                                      >
                                        <span className="text-[7.5pt] leading-[1.2] block">
                                          {partDetail || ""}
                                        </span>
                                      </td>
                                      <td
                                        className="border-[0.1px] border-black text-left align-top whitespace-nowrap"
                                        style={{ padding: "1px 3px" }}
                                      >
                                        <span className="text-[7.5pt]">
                                          {formatCurrency(part?.amount)}
                                        </span>
                                      </td>
                                    </tr>
                                  );
                                }
                                return (
                                  <tr
                                    key={`part_empty_${i}`}
                                    className="break-inside-avoid"
                                  >
                                    <td
                                      className="border-[0.1px] border-black"
                                      style={{
                                        padding: "1px 3px",
                                        height: "14px",
                                      }}
                                    />
                                    <td
                                      className="border-[0.1px] border-black"
                                      style={{
                                        padding: "1px 3px",
                                        height: "14px",
                                      }}
                                    />
                                    <td
                                      className="border-[0.1px] border-black"
                                      style={{
                                        padding: "1px 3px",
                                        height: "14px",
                                      }}
                                    />
                                    <td
                                      className="border-[0.1px] border-black"
                                      style={{
                                        padding: "1px 3px",
                                        height: "14px",
                                      }}
                                    />
                                  </tr>
                                );
                              })}

                              {isLastPage && (
                                <tr key="part_totals">
                                  <td
                                    className="border-b border-black p-0.5 font-semibold text-[7.5pt]"
                                    colSpan={3}
                                  >
                                    Total Parts Cost:
                                  </td>
                                  <td className="border-b border-black p-0.5 font-semibold text-[7.5pt] whitespace-nowrap">
                                    {phpCurrency(partsTotal)}
                                  </td>
                                </tr>
                              )}
                            </tbody>
                          </table>
                        </div>

                        {isLastPage && (
                          <>
                            <div className="flex justify-between items-center border-[0.1px] border-black border-t-0 py-0.5 w-full">
                              <div
                                className="font-bold ml-1"
                                style={{ fontSize: "10pt" }}
                              >
                                Grand Total: {phpCurrency(grandTotal)}
                              </div>
                            </div>

                            <div className="py-1 w-full">
                              <span className="font-bold mr-2">
                                Your Next Service Schedule is:
                              </span>
                              <span className="underline inline-block">
                                {formatDate(
                                  data.nextScheduleDate ||
                                    data.next_schedule_date,
                                ) || "N/A"}
                              </span>
                              <span> or </span>
                              <span className="underline inline-block">
                                {data.nextScheduleKms ||
                                  data.next_schedule_kms ||
                                  "N/A"}
                              </span>
                              <span> kms (whichever comes first)</span>
                            </div>

                            <div className="flex mt-1 w-full">
                              <span className="font-bold mr-2">
                                General Remarks:
                              </span>
                              <span className="underline flex-1">
                                {data.general_remarks || "N/A"}
                              </span>
                            </div>
                          </>
                        )}
                      </div>
                    )}

                    {isLastPage && (
                      <>
                        <div
                          className="mt-0.5 grid grid-cols-3 gap-2 text-xs w-full"
                          style={{
                            fontSize: isReprint ? "7.5pt" : "9pt",
                            lineHeight: "1",
                          }}
                        >
                          <div className="text-center p-0.5">
                            <div className="mb-0.5 pb-0.5 h-4" />
                            <p
                              className="text-left mb-2"
                              style={{ fontSize: isReprint ? "7.5pt" : "9pt" }}
                            >
                              Prepared by:
                            </p>
                            <p className="underline">
                              {data.service_advisor || "N/A"}
                            </p>
                            <p
                              className="text-gray-600"
                              style={{ fontSize: isReprint ? "7pt" : "9pt" }}
                            >
                              (Signature Over Printed Name)
                            </p>
                            <p style={{ fontSize: isReprint ? "7pt" : "9pt" }}>
                              Salesrep/Service Advisor
                            </p>
                          </div>
                          <div className="text-center p-0.5">
                            <div className="mb-0.5 pb-0.5 h-4" />
                            <p
                              className="text-left mb-2"
                              style={{ fontSize: isReprint ? "7.5pt" : "9pt" }}
                            >
                              Checked by:
                            </p>
                            <p className="underline">
                              {data.branch_manager || "N/A"}
                            </p>
                            <p
                              className="text-gray-600"
                              style={{ fontSize: isReprint ? "7pt" : "9pt" }}
                            >
                              (Signature Over Printed Name)
                            </p>
                            <p style={{ fontSize: isReprint ? "7pt" : "9pt" }}>
                              BM/BS
                            </p>
                          </div>
                          <div className="text-center p-0.5">
                            <div className="mb-0.5 pb-0.5 h-4" />
                            <p
                              className="text-left mb-2"
                              style={{ fontSize: isReprint ? "7.5pt" : "9pt" }}
                            >
                              Conformed by:
                            </p>
                            <p className="underline">
                              {data.customer?.name || "N/A"}
                            </p>
                            <p
                              className="text-gray-600"
                              style={{ fontSize: isReprint ? "7pt" : "9pt" }}
                            >
                              (Signature Over Printed Name)
                            </p>
                            <p style={{ fontSize: isReprint ? "7pt" : "9pt" }}>
                              Customer
                            </p>
                          </div>
                        </div>

                        <div
                          className="flex mt-2 w-full"
                          style={{ fontSize: "8pt" }}
                        >
                          <span className="font-bold mr-2">Receipt #:</span>
                          <span className="w-30 border-b border-black mt-1">
                            {data.receipt_number || ""}
                          </span>
                        </div>
                        <div
                          className="flex mt-1 w-full"
                          style={{ fontSize: "8pt" }}
                        >
                          <span className="font-bold mr-2">
                            Cashier&apos;s Signature:
                          </span>
                          <span className="w-30 border-b border-black mt-1" />
                        </div>

                        <p className="absolute inset-0 flex justify-center items-center pointer-events-none z-10">
                          <span className="text-7xl font-extrabold text-[#DC2626] -rotate-45 opacity-40">
                            {data.status === "cancelled" ? "CANCELLED" : ""}
                          </span>
                        </p>

                        <p
                          className="mt-0.5 text-center text-[#DC2626] w-full"
                          style={{ fontSize: "8pt" }}
                        >
                          {data.reason_for_cancellation
                            ? data.reason_for_cancellation
                            : ""}
                        </p>
                      </>
                    )}

                    {isReprint && (
                      <span
                        className="absolute bottom-1 left-1 font-semibold"
                        style={{ fontSize: "7pt" }}
                      >
                        Page {pageIndex + 1} of {totalPages}
                      </span>
                    )}

                    {isReprint && copyIndex === 1 && (
                      <>
                        <span
                          className="absolute bottom-3 right-1 text-xs"
                          style={{ fontSize: "6pt" }}
                        >
                          {WEBSITE_URL}
                        </span>
                        <span
                          className="absolute bottom-0 right-1 text-xs"
                          style={{ fontSize: "7pt" }}
                        >
                          Customer&apos;s Copy
                        </span>
                      </>
                    )}
                  </div>
                </div>
              ))}
            </div>
          );
        })}
      </div>
    </>
  );
};

export default ViewJobOrder;
