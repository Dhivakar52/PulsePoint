import React from "react";
import { AlertCircle, FileText, Loader2, RefreshCw, Star, User } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { getNpsBadgeVariant } from "@/lib/badgeUtils";
import type {
  SurveyQuestionAnswer,
  SurveyResponseRecord,
} from "@/mocks/surveyResponse.mock";

export type SurveyResponseDetailTab = "patient-details" | "questions";

export interface SurveyResponseDetailTabsProps {
  record: SurveyResponseRecord;
  activeTab: SurveyResponseDetailTab;
  onTabChange: (tab: SurveyResponseDetailTab) => void;
  questions?: SurveyQuestionAnswer[];
  isLoadingQuestions?: boolean;
  questionsError?: string | null;
  onRetryQuestions?: () => void;
}

/**
 * Reusable two-tab View Response content (Patient Details + Questions & Answers)
 * shared between the Survey Response and Ticket slide-over panels.
 */
export const SurveyResponseDetailTabs: React.FC<
  SurveyResponseDetailTabsProps
> = ({
  record,
  activeTab,
  onTabChange,
  questions,
  isLoadingQuestions = false,
  questionsError = null,
  onRetryQuestions,
}) => {
  const questionItems = questions ?? record.questions ?? [];
  const patientDetailRows: [string, string][] = [
    ["Patient Name", record.patientName || "-"],
    ["Age/Gender", record.ageGender || "-"],
    ["UHID No", record.uhidNo || "-"],
    ["Global UHID", record.globalUhidNo || "-"],
    ["Department", record.department || "-"],
    ["Doctor", record.doctor || "-"],
    [
      "Invoice Type",
      record.invoiceType ||
      (record.billNo.startsWith("IPB")
        ? "IP Billing"
        : record.billNo
          ? "OP Billing"
          : "-"),
    ],
    ["Invoice No", record.billNo || "-"],
    ["Invoice Date", record.invoiceDate || "-"],
    ["Mobile No", record.phoneNumber || "-"],
    ["Email", record.email || "-"],
    [
      "Visit Type",
      record.visitType ||
      (record.billNo.startsWith("IPB") ? "IPD Visit" : "New Visit"),
    ],
    ["L1 Reason", record.l1Reason || "-"],
    ["L2 Reason", record.l2Reason || "-"],
  ];

  return (
    <Tabs
      value={activeTab}
      onValueChange={(value) => onTabChange(value as SurveyResponseDetailTab)}
      className="w-full text-xs"
    >
      {/* Horizontal Two-Tab Navigation */}
      <div className="sticky -top-6 z-10 bg-white pt-1 pb-4 -mx-6 px-6 border-b border-slate-200/80 mb-5">
        <TabsList className="grid w-full grid-cols-2 h-auto rounded-lg bg-slate-100 p-1 border border-slate-200/70">
          <TabsTrigger
            value="patient-details"
            className="flex items-center justify-center gap-2 rounded-md px-3 py-2 text-xs sm:text-xs font-semibold text-slate-600 transition-all duration-200 hover:text-slate-900 data-[state=active]:bg-[#08805e] data-[state=active]:text-white data-[state=active]:hover:text-white data-[state=active]:shadow-sm cursor-pointer"
          >
            <User className="h-3.5 w-3.5 shrink-0" />
            <span>Patient Details</span>
          </TabsTrigger>
          <TabsTrigger
            value="questions"
            className="flex items-center justify-center gap-2 rounded-md px-3 py-2 text-xs sm:text-xs font-semibold text-slate-600 transition-all duration-200 hover:text-slate-900 data-[state=active]:bg-[#08805e] data-[state=active]:text-white data-[state=active]:hover:text-white data-[state=active]:shadow-sm cursor-pointer"
          >
            <FileText className="h-3.5 w-3.5 shrink-0" />
            <span>Questions &amp; Answers</span>
          </TabsTrigger>
        </TabsList>
      </div>

      {/* Tab 1: Patient Details */}
      <TabsContent
        value="patient-details"
        className="mt-0 w-full focus-visible:outline-none animate-in fade-in-0 duration-200"
      >
        <div className="rounded-lg border border-slate-200 bg-white overflow-hidden">
          <div className="flex items-center justify-between px-4 py-3 bg-slate-50/80 border-b border-slate-200">
            <h3 className="text-xs font-semibold text-slate-800">
              <span className="text-[#08805e]">Patient Details</span>
              {" - "}
              {record.surveyName}
            </h3>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 p-4">
            {patientDetailRows.map(([label, value]) => (
              <div
                key={label}
                className="rounded-md border border-slate-100 bg-slate-50/50 px-3 py-2.5 flex flex-col gap-1"
              >
                <span className="text-[11px] font-medium text-slate-500">
                  {label}
                </span>
                <span
                  className="text-xs font-semibold text-slate-800 break-words"
                  title={value}
                >
                  {value}
                </span>
              </div>
            ))}
          </div>
        </div>
      </TabsContent>

      {/* Tab 2: Questions & Answers */}
      <TabsContent
        value="questions"
        className="mt-0 w-full focus-visible:outline-none animate-in fade-in-0 duration-200"
      >
        {isLoadingQuestions ? (
          <div className="flex flex-col items-center justify-center gap-2.5 py-12 text-slate-500">
            <Loader2 className="h-5 w-5 animate-spin text-[#08805e]" />
            <span className="text-xs font-medium">Loading survey questions...</span>
          </div>
        ) : questionsError ? (
          <div className="rounded-lg border border-rose-200 bg-rose-50 p-4 flex items-center justify-between gap-3 text-rose-700">
            <span className="flex items-center gap-2 text-xs">
              <AlertCircle className="h-4 w-4 shrink-0" />
              <span>{questionsError}</span>
            </span>
            {onRetryQuestions && (
              <button
                type="button"
                onClick={onRetryQuestions}
                className="inline-flex items-center gap-1.5 rounded-md border border-rose-300 bg-white px-2.5 py-1 text-[11px] font-semibold text-rose-700 hover:bg-rose-100 cursor-pointer transition shrink-0"
              >
                <RefreshCw className="h-3 w-3" />
                <span>Retry</span>
              </button>
            )}
          </div>
        ) : questionItems.length === 0 ? (
          <div className="rounded-lg border border-slate-200 bg-slate-50/70 p-6 text-center text-xs text-slate-500">
            No question responses found for this submission.
          </div>
        ) : (
        <div className="space-y-3">
          {questionItems.map((qa) => {
            const trimmedAnswer = qa.answer.trim();
            const isNumericRating = /^(10|[0-9])$/.test(trimmedAnswer);
            const numericScore = isNumericRating
              ? Number(trimmedAnswer)
              : null;
            const isStarScale = qa.ratingScale === "5";
            const isNpsQuestion =
              !isStarScale &&
              (qa.ratingScale === "10" ||
                qa.number === 1 ||
                qa.number === 2 ||
                /recommend/i.test(qa.question) ||
                (numericScore !== null && numericScore > 5));

            return (
              <div
                key={qa.number}
                className="rounded-lg border border-slate-200 bg-white p-4 space-y-2.5 transition-colors hover:border-slate-300"
              >
                <div className="flex items-start gap-2.5">
                  <span className="inline-flex h-5 min-w-5 items-center justify-center rounded-md bg-emerald-50 border border-emerald-200 px-1.5 text-[11px] font-semibold text-[#08805e] shrink-0 mt-0.5">
                    {qa.number}
                  </span>
                  <p className="text-xs font-semibold text-slate-800 leading-relaxed">
                    {qa.question}
                  </p>
                </div>

                <div className="pl-7.5">
                  {isNumericRating && numericScore !== null ? (
                    isNpsQuestion ? (
                      <div className="flex items-center gap-2 flex-wrap">
                        <Badge
                          variant={getNpsBadgeVariant(trimmedAnswer)}
                          icon={<Star className="h-3 w-3 fill-current" />}
                        >
                          {qa.answer}
                        </Badge>
                        <span className="text-[11px] font-medium text-slate-500">
                          Score (0–10)
                        </span>
                      </div>
                    ) : (
                      <div className="flex items-center gap-2.5 flex-wrap">
                        <div
                          className="flex items-center gap-1"
                          aria-label={`Rating ${trimmedAnswer} out of 5`}
                        >
                          {[1, 2, 3, 4, 5].map((star) => (
                            <Star
                              key={star}
                              className={`h-3.5 w-3.5 ${star <= numericScore
                                ? "text-amber-500 fill-amber-400"
                                : "text-slate-200 fill-slate-100"
                                }`}
                            />
                          ))}
                        </div>
                        <Badge
                          variant={
                            numericScore >= 4
                              ? "success"
                              : numericScore === 3
                                ? "warning"
                                : "danger"
                          }
                        >
                          {qa.answer}
                        </Badge>
                      </div>
                    )
                  ) : (
                    <p
                      className={`text-xs leading-relaxed break-words rounded-md px-3 py-2 border ${trimmedAnswer === "-" || trimmedAnswer === ""
                        ? "text-slate-400 bg-slate-50/60 border-slate-100"
                        : "text-slate-700 bg-slate-50 border-slate-200/70"
                        }`}
                    >
                      {qa.answer}
                    </p>
                  )}
                </div>
              </div>
            );
          })}
        </div>
        )}
      </TabsContent>
    </Tabs>
  );
};
