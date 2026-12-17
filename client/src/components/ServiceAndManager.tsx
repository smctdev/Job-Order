"use client";

import { useId } from "react";
import Input from "./ui/input";
import { Label } from "./ui/label";
import { SelectableDropdown } from "./selectable-dropdown";

export default function ServiceAndManager({
  errors,
  signatures,
  setSignatures,
  receiptNumber,
  setReceiptNumber,
  serviceAdvisorOptions = [],
  branchManagerOptions = [],
}: any) {
  const uid = useId();
  const serviceAdvisorId = `service-advisor-${uid}`;
  const branchManagerId = `branch-manager-${uid}`;
  const receiptNumberId = `receipt-number-${uid}`;

  return (
    <>
      <div className="grid grid-cols-3 gap-4 mb-6">
        <div>
          <Label htmlFor={serviceAdvisorId}>
            Salesrep/Service Advisor<span className="text-red-500">*</span>
          </Label>
          <SelectableDropdown
            id={serviceAdvisorId}
            name="serviceAdvisor"
            options={serviceAdvisorOptions}
            value={signatures.serviceAdvisor}
            placeholder="Select Salesrep/Service Advisor"
            emptyMessage="No advisors found."
            inputError={errors.serviceAdvisor}
            onChange={(val) =>
              setSignatures((prev: any) => ({
                ...prev,
                serviceAdvisor: val as string,
              }))
            }
          />
        </div>

        <div>
          <Label htmlFor={branchManagerId}>
            BM/BS<span className="text-red-500">*</span>
          </Label>
          <SelectableDropdown
            id={branchManagerId}
            name="branchManager"
            options={branchManagerOptions}
            value={signatures.branchManager}
            placeholder="Select BM/BS"
            emptyMessage="No BM/BS found."
            inputError={errors.branchManager}
            onChange={(val) =>
              setSignatures((prev: any) => ({
                ...prev,
                branchManager: val as string,
              }))
            }
          />
        </div>
      </div>

      <div className="mt-4">
        <Label htmlFor={receiptNumberId}>Receipt/SI Number:</Label>
        <Input
          id={receiptNumberId}
          name="receiptNumber"
          error={errors.receiptNumber}
          placeholder=""
          className="w-80 mt-1"
          value={receiptNumber}
          onChange={(e) => setReceiptNumber(e.target.value)}
        />
        {errors.receiptNumber && (
          <p className="text-red-500 text-xs mt-1">{errors.receiptNumber}</p>
        )}
      </div>
    </>
  );
}