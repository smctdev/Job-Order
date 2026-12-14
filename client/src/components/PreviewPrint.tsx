// components/PreviewPrint.tsx
"use client";

import phpCurrency from "@/utils/phpCurrency";
import formatDate from "@/utils/format-date";
import {
  DiagnosisKeys,
  DiagnosisState,
  JobAmountsType,
  PartsAmountsType,
  JobRequest,
  PartsReplacement,
  PartsBrand,
  PartsNumber,
  PartsQuantity,
  JobOthersItem,
  PartsOthersItem,
} from "@/types/jobOrderFormType";
import { jobItems } from "@/constants/job-items";
import { partsItems } from "@/constants/part-items";
import { motorsdiagnosisItems } from "@/constants/motors-diagnosis";
import { trimotorsdiagnosisItems } from "@/constants/trimotors-diagnosis";

interface PreviewJobOrderProps {
  data: {
    branch: string;
    customerName: string;
    address: string;
    date: string;
    contact: string;
    model: string;
    engineFrameNo: string;
    purchaseDate: string;
    estimatedRepairTime: string;
    repairStart: string;
    repairEnd: string;
    mileage: string;
    motorcycleUnit: string;
    remarks: string;
    engineUnit: string;
    engineCondition: string;
    contentUbox: string;
    diagnosis: Record<DiagnosisKeys, DiagnosisState>;
    jobRequest: JobRequest;
    partsReplacement: PartsReplacement;
    partsBrand: PartsBrand;
    partsNumber: PartsNumber;
    partsQuantity: PartsQuantity;
    jobAmounts: JobAmountsType;
    partsAmounts: PartsAmountsType;
    nextScheduleDate: string;
    nextScheduleKms: string;
    generalRemarks: string;
    serviceAdvisor: string;
    branchManager: string;
    mechanic: string[];
    jobOrderNumber: string;
    transactionCode: string;
    assignedMechanics: any[];
    receiptNumber: string;
    dealersName?: string;
    status?: string;
    reasonForCancellation?: string;
  };
  hasRestData?: boolean;
}

const PreviewPrint = ({ data }: PreviewJobOrderProps) => {
  const jobTotal = Object.values(data.jobAmounts || {}).reduce(
    (s: number, v) => s + (Number(v) || 0),
    0,
  );
  const partsTotal = Object.values(data.partsAmounts || {}).reduce(
    (s: number, v) => s + (Number(v) || 0),
    0,
  );
  const grandTotal = jobTotal + partsTotal;

  const formatCurrency = (amount: number | undefined): string => {
    if (amount === undefined || amount === null) return "";
    return phpCurrency(amount);
  };

  const getDiagnosisLabel = (key: string): string =>
    [...trimotorsdiagnosisItems, ...motorsdiagnosisItems].find(
      (it) => it.key === key,
    )?.label || key;

  const getCouponName = (couponId: string | undefined): string => {
    if (!couponId) return "";
    const coupons = [
      { id: 1, name: "Coupon 1" },
      { id: 2, name: "Coupon 2" },
      { id: 3, name: "Coupon 3" },
      { id: 4, name: "Coupon 4" },
      { id: 5, name: "Coupon 5" },
      { id: 6, name: "Coupon 6" },
    ];
    return (
      coupons.find((c) => c.name === couponId)?.name || `Coupon ${couponId}`
    );
  };

  // Parse "(CODE) - Branch Name" into code & branchName matching ViewJobOrder
  const branchCodeMatch = data.branch?.match(/\(([^)]+)\)/);
  const branchCode =
    branchCodeMatch?.[1] ||
    data.branch?.replace("(", "").replace(")", "").split(" ")[0] ||
    "";
  const branchName = data.branch?.includes(" - ")
    ? data.branch.split(" - ").slice(1).join(" - ")
    : data.branch || "N/A";

  const mechanicNames =
    data.assignedMechanics
      ?.map((m: any) => (typeof m === "string" ? m : m.name))
      .join(", ") || "";

  // Normalize NG Diagnosis items into ViewJobOrder's array shape
  const normalizedDiagnosis = Object.entries(data.diagnosis || {})
    .filter(([, val]) => val?.status === "ng")
    .map(([key, val], idx) => ({
      id: idx,
      title: key,
      status: val.status || "ng",
      remarks: val.remarks || "",
    }));

  // Normalize Job Requests (regular + othersItems)
  const jobMap = Object.fromEntries(
    jobItems.map((item) => [item.key, item.label]),
  );

  const regularJobKeys = [
    "coupon",
    "changeOil",
    "overhaul",
    "chainSprocket",
    "carburetor",
    "brakeSystem",
    "steeringSystem",
    "suspensionSystem",
    "wheelsSpokes",
    "wheelAdjustment",
    "batteryCharging",
    "minorElectrical",
    "majorElectrical",
    "installAccessories",
    "generalCheckup",
    "warrantyRepair",
    "cvtCleaning",
    "minorTuneUp",
    "majorTuneUp",
    "throttleBodyCleaning",
    "replaceBrakePad",
    "replaceBrakeShoe",
    "checkUpCVT",
    "replaceCVTParts",
    "replaceCoolant",
    "adjustBallRace",
    "replaceBallRace",
    "replaceForkOilAndOilSeal",
    "upholstery",
    "contractor",
  ];

  const normalizedRegularJobs = regularJobKeys
    .filter((key) => {
      if (key === "coupon") {
        return !!(data.jobRequest?.coupon && data.jobRequest?.selectedCoupon);
      }
      return !!data.jobRequest?.[key as keyof JobRequest];
    })
    .map((key) => {
      if (key === "coupon") {
        const couponName = getCouponName(data.jobRequest.selectedCoupon);
        return {
          category: `Coupon - ${couponName}`,
          part_brand: data.jobRequest.couponBrand || "n/a",
          amount:
            data.jobAmounts?.[
              "selectedCoupon" as keyof typeof data.jobAmounts
            ] || 0,
        };
      }
      return {
        category: jobMap[key] || key,
        part_brand: "n/a",
        amount: data.jobAmounts?.[key as keyof typeof data.jobAmounts] || 0,
      };
    });

  const normalizedOtherJobs = (
    data.jobRequest?.others && data.jobRequest?.othersItems
      ? data.jobRequest.othersItems
      : []
  ).map((item: JobOthersItem) => ({
    category: item.description,
    part_brand: "n/a",
    amount: Number(item.amount) || 0,
  }));

  const allJobs = [...normalizedRegularJobs, ...normalizedOtherJobs];

  // Normalize Parts Replacement (regular + partsOthersItems)
  const partsMap = Object.fromEntries(
    partsItems.map((item) => [item.key, item.label]),
  );

  const regularPartKeys = [
    "engineOil",
    "drainPlugWasher",
    "tappetORing",
    "sparkPlug",
    "airCleanerElement",
    "brakeShoePads",
    "gaskets",
    "battery",
    "chainSprocketBelt",
    "fuelHose",
    "tiresTubesFlaps",
    "bulbs",
    "bearings",
    "springs",
    "rubberPartsOilSeal",
    "plasticParts",
    "brakeFluid",
    "coolant",
    "gearOil",
    "oilFilter",
    "rag",
    "grease",
  ];

  const normalizedRegularParts = regularPartKeys
    .filter((key) => {
      const qty = data.partsQuantity?.[key as keyof PartsQuantity] ?? 1;
      return !!(
        data.partsReplacement?.[key as keyof PartsReplacement] && qty > 0
      );
    })
    .map((key) => ({
      category: partsMap[key] || key.replace(/([A-Z])/g, " $1").trim(),
      quantity: data.partsQuantity?.[key as keyof PartsQuantity] ?? 1,
      part_brand: data.partsBrand?.[key as keyof PartsBrand] || "",
      part_number: data.partsNumber?.[key as keyof PartsNumber] || "",
      amount: data.partsAmounts?.[key as keyof typeof data.partsAmounts] || 0,
    }));

  const normalizedOtherParts = (
    data.partsReplacement?.partsOthers &&
    data.partsReplacement?.partsOthersItems
      ? data.partsReplacement.partsOthersItems
      : []
  ).map((item: PartsOthersItem) => ({
    category: item.description,
    quantity: item.quantity,
    part_brand: item.brand || "",
    part_number: item.partNumber || "",
    amount: Number(item.amount) || 0,
  }));

  const allParts = [...normalizedRegularParts, ...normalizedOtherParts];
  const maxItems = Math.max(allJobs.length, allParts.length);

  const formatPartDetail = (part: {
    part_brand?: string;
    part_number?: string;
  }): string => {
    if (part?.part_brand && part?.part_number) {
      return `${part.part_brand}-${part.part_number}`;
    } else if (part?.part_brand) {
      return part.part_brand;
    } else if (part?.part_number) {
      return `#${part.part_number}`;
    }
    return "";
  };

  return (
    <div className="w-full">
      <div className="p-1 font-sans bg-white border border-black text-black leading-tight box-border relative w-full">
        {/* Header */}
        <div className="flex flex-col justify-center items-center mb-0.5 w-full">
          <div className="flex justify-between items-center w-full">
            <div className="flex-1 font-bold text-[9px]">
              {data.transactionCode}
            </div>
            <img
              src="/smct-header.jpg"
              alt="Company Logo"
              className="h-10 w-auto"
            />
            <div className="flex-1 flex justify-end items-center">
              <h3 className="text-right font-bold">
                {`${branchCode}-${data.jobOrderNumber || "N/A"}`}
              </h3>
            </div>
          </div>

          <h2 className="font-bold border-t border-b border-black py-0.5 my-0.5 text-center w-full">
            VEHICLE CHECKLIST
          </h2>
        </div>

        {/* Customer & Vehicle Info Grid */}
        <div
          className="mb-1 grid grid-cols-2 gap-x-2 gap-y-0.5 w-full"
          style={{ fontSize: "9pt", lineHeight: "1" }}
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
              {data.engineFrameNo || "N/A"}
            </span>
          </div>
          <div className="flex">
            <span className="font-bold w-28">Branch Name:</span>
            <span className="border-b border-black flex-1">{branchName}</span>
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
              {data.customerName || "N/A"}
            </span>
          </div>
          <div className="flex">
            <span className="font-bold w-24">Purchased Date:</span>
            <span className="border-b border-black flex-1">
              {data.purchaseDate
                ? formatDate(new Date(data.purchaseDate))
                : "N/A"}
            </span>
          </div>
          <div className="flex">
            <span className="font-bold w-28">Contact Number:</span>
            <span className="border-b border-black flex-1">
              {data.contact || "N/A"}
            </span>
          </div>
          <div className="flex">
            <span className="font-bold w-24">Estimated Repair Time:</span>
            <span className="border-b border-black flex-1">
              {data.estimatedRepairTime || "N/A"}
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
              {data.repairStart || "N/A"}
            </span>
          </div>
          <div className="flex">
            <span className="font-bold w-28">Address:</span>
            <span className="border-b border-black flex-1">
              {data.address || "N/A"}
            </span>
          </div>
          <div className="flex">
            <span className="font-bold w-24">Repair End Time:</span>
            <span className="border-b border-black flex-1">
              {data.repairEnd || "N/A"}
            </span>
          </div>
          <div className="flex">
            <span className="font-bold w-28">Category:</span>
            <span className="border-b border-black flex-1">
              {data.remarks || "N/A"}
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
              {data.dealersName || "N/A"}
            </span>
          </div>
        </div>

        {/* Motorcycle's Diagnosis */}
        <div className="mb-1 text-xs w-full">
          <h3 className="font-bold text-center border-[0.1px] border-black py-0.5 bg-gray-100 text-[7.5pt]">
            MOTORCYCLE&apos;S DIAGNOSIS
          </h3>

          {normalizedDiagnosis.length > 0 ? (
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
                {normalizedDiagnosis.map((item) => (
                  <tr key={item.id}>
                    <td className="border-[0.1px] border-black p-px w-1/3">
                      {getDiagnosisLabel(item.title)}
                    </td>
                    <td className="border-[0.1px] border-black p-px text-center font-bold text-red-600 w-1/3">
                      {item.status?.toUpperCase() || "N/A"}
                    </td>
                    <td className="border-[0.1px] border-black p-px w-1/3">
                      {item.remarks || "N/A"}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : (
            <div className="border-[0.1px] border-black p-1 text-center">
              <p className="font-semibold">All diagnosis are OK</p>
            </div>
          )}
        </div>

        {/* Job Order (Side-by-side Job Request & Parts Used tables) */}
        <div className="mb-0.5 text-xs w-full">
          <h3 className="font-bold text-center border-[0.1px] border-black py-0.5 bg-gray-100 text-[6.5pt]">
            JOB ORDER
          </h3>
          <div className="flex gap-1 w-full">
            {/* Left Table: Specific Job(s) Request */}
            <table
              className="w-[42%] border-collapse border-[0.1px] border-black"
              style={{ fontSize: "9pt", lineHeight: "1" }}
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
                  const job = allJobs[i];
                  if (job) {
                    const jobLabel = job.category || "";
                    const jobBrand =
                      job.part_brand && job.part_brand.toLowerCase() !== "n/a"
                        ? ` - ${job.part_brand}`
                        : "";

                    return (
                      <tr key={`job_${i}`} className="break-inside-avoid">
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
                    <tr key={`job_empty_${i}`} className="break-inside-avoid">
                      <td
                        className="border-[0.1px] border-black"
                        style={{ padding: "1px 3px", height: "14px" }}
                      />
                      <td
                        className="border-[0.1px] border-black"
                        style={{ padding: "1px 3px", height: "14px" }}
                      />
                    </tr>
                  );
                })}

                <tr key="job_totals">
                  <td className="border-b border-black p-0.5 font-semibold text-[7.5pt]">
                    Total Labor Cost:
                  </td>
                  <td className="border-b border-black p-0.5 font-semibold text-[7.5pt] whitespace-nowrap">
                    {phpCurrency(jobTotal)}
                  </td>
                </tr>
              </tbody>
            </table>

            {/* Right Table: Parts Used */}
            <table
              className="w-[58%] border-collapse border-[0.1px] border-black"
              style={{
                fontSize: "9pt",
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
                  const part = allParts[i];
                  if (part) {
                    const partDetail = formatPartDetail(part);
                    return (
                      <tr key={`part_${i}`} className="break-inside-avoid">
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
                            {part.quantity || ""}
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
                            {formatCurrency(part.amount)}
                          </span>
                        </td>
                      </tr>
                    );
                  }
                  return (
                    <tr key={`part_empty_${i}`} className="break-inside-avoid">
                      <td
                        className="border-[0.1px] border-black"
                        style={{ padding: "1px 3px", height: "14px" }}
                      />
                      <td
                        className="border-[0.1px] border-black"
                        style={{ padding: "1px 3px", height: "14px" }}
                      />
                      <td
                        className="border-[0.1px] border-black"
                        style={{ padding: "1px 3px", height: "14px" }}
                      />
                      <td
                        className="border-[0.1px] border-black"
                        style={{ padding: "1px 3px", height: "14px" }}
                      />
                    </tr>
                  );
                })}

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
              </tbody>
            </table>
          </div>

          {/* Grand Total */}
          <div className="flex justify-between items-center border-[0.1px] border-black border-t-0 py-0.5 w-full">
            <div className="font-bold ml-1" style={{ fontSize: "10pt" }}>
              Grand Total: {phpCurrency(grandTotal)}
            </div>
          </div>

          {/* Next Service Schedule */}
          <div className="py-1 w-full">
            <span className="font-bold mr-2">
              Your Next Service Schedule is:
            </span>
            <span className="underline inline-block">
              {data.nextScheduleDate
                ? formatDate(new Date(data.nextScheduleDate))
                : "N/A"}
            </span>
            <span> or </span>
            <span className="underline inline-block">
              {data.nextScheduleKms || "N/A"}
            </span>
            <span> kms (whichever comes first)</span>
          </div>

          {/* General Remarks */}
          <div className="flex mt-1 w-full">
            <span className="font-bold mr-2">General Remarks:</span>
            <span className="underline flex-1">
              {data.generalRemarks || "N/A"}
            </span>
          </div>
        </div>

        {/* Signatures & Receipt Footer */}
        <div
          className="mt-0.5 grid grid-cols-3 gap-2 text-xs w-full"
          style={{ fontSize: "9pt", lineHeight: "1" }}
        >
          <div className="text-center p-0.5">
            <div className="mb-0.5 pb-0.5 h-4" />
            <p className="text-left mb-2" style={{ fontSize: "9pt" }}>
              Prepared by:
            </p>
            <p className="underline">{data.serviceAdvisor || "N/A"}</p>
            <p className="text-gray-600" style={{ fontSize: "9pt" }}>
              (Signature Over Printed Name)
            </p>
            <p style={{ fontSize: "9pt" }}>Salesrep/Service Advisor</p>
          </div>
          <div className="text-center p-0.5">
            <div className="mb-0.5 pb-0.5 h-4" />
            <p className="text-left mb-2" style={{ fontSize: "9pt" }}>
              Checked by:
            </p>
            <p className="underline">{data.branchManager || "N/A"}</p>
            <p className="text-gray-600" style={{ fontSize: "9pt" }}>
              (Signature Over Printed Name)
            </p>
            <p style={{ fontSize: "9pt" }}>BM/BS</p>
          </div>
          <div className="text-center p-0.5">
            <div className="mb-0.5 pb-0.5 h-4" />
            <p className="text-left mb-2" style={{ fontSize: "9pt" }}>
              Conformed by:
            </p>
            <p className="underline">{data.customerName || "N/A"}</p>
            <p className="text-gray-600" style={{ fontSize: "9pt" }}>
              (Signature Over Printed Name)
            </p>
            <p style={{ fontSize: "9pt" }}>Customer</p>
          </div>
        </div>

        <div className="flex mt-2 w-full" style={{ fontSize: "8pt" }}>
          <span className="font-bold mr-2">Receipt #:</span>
          <span className="w-30 border-b border-black mt-1">
            {data.receiptNumber || ""}
          </span>
        </div>
        <div className="flex mt-1 w-full" style={{ fontSize: "8pt" }}>
          <span className="font-bold mr-2">Cashier&apos;s Signature:</span>
          <span className="w-30 border-b border-black mt-1" />
        </div>
      </div>
    </div>
  );
};

export default PreviewPrint;