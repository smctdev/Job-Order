import { useAuth } from "@/context/authContext";
import acronymName from "@/utils/acronymName";
import capitalize from "@/utils/capitalize";
import { Dialog } from "@base-ui/react/dialog";
import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Activity,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { FaBars } from "react-icons/fa6";
import { Button } from "../ui/button";
import { sidebarData } from "@/constants/sidebarData";
import Swal from "sweetalert2";
import {
  FaBell,
  FaCheckDouble,
  FaDownload,
  FaExclamationCircle,
  FaSignOutAlt,
  FaSpinner,
} from "react-icons/fa";
import { Tooltip, TooltipContent, TooltipTrigger } from "../ui/tooltip";
import { api } from "@/lib/api";

type RoleType = {
  name: string;
};

type ExportJobItem = {
  id: number;
  uuid: string;
  status: "pending" | "processing" | "completed" | "failed" | "expired";
  progress: number;
  filters?: {
    start_date?: string;
    end_date?: string;
    user_id?: number | string | null;
    branch_name?: string | null;
    area_manager_id?: number | string | null;
    area_manager_name?: string | null;
    job_order_type?: string | null;
    search?: string | null;
  };
  file_name?: string;
  file_exists?: boolean;
  error_message?: string | null;
  created_at?: string;
  updated_at?: string;
  notification?: {
    id: string;
    read_at: string | null;
  } | null;
};

function getExportDateRange({ filters }: ExportJobItem) {
  return filters?.start_date && filters.end_date
    ? `${filters.start_date} to ${filters.end_date}`
    : null;
}

function getExportFilters({ filters }: ExportJobItem) {
  return [
    {
      label: "Branch",
      value: filters?.user_id && (filters.branch_name || `#${filters.user_id}`),
    },
    {
      label: "Area Manager",
      value: filters?.area_manager_id && (filters.area_manager_name || `#${filters.area_manager_id}`),
    },
    {
      label: "Job Order Type",
      value: filters?.job_order_type && capitalize(filters.job_order_type),
    },
    { label: "Search", value: filters?.search },
  ].filter(({ value }) => Boolean(value));
}

export default function Sidebar({
  isSidebarOpen,
  handleToggleSidebar,
}: {
  isSidebarOpen: boolean;
  handleToggleSidebar: () => void;
}) {
  const { handleLogout, user } = useAuth();
  const [dropDownOpen, setDropdownOpen] = useState<boolean>(false);
  const [notifOpen, setNotifOpen] = useState<boolean>(false);
  const [exportJobs, setExportJobs] = useState<ExportJobItem[]>([]);
  const [unreadCount, setUnreadCount] = useState<number>(0);
  const [isLoadingExports, setIsLoadingExports] = useState<boolean>(false);
  const [selectedExport, setSelectedExport] = useState<ExportJobItem | null>(null);
  const [exportDetailsOpen, setExportDetailsOpen] = useState(false);
  const [downloadingUuid, setDownloadingUuid] = useState<string | null>(null);
  const [downloadError, setDownloadError] = useState<{ uuid: string; message: string } | null>(null);
  const [pendingTicketCount, setPendingTicketCount] = useState<number>(0);

  const buttonRef = useRef<HTMLButtonElement>(null);
  const dropdownRef = useRef<HTMLDivElement>(null);
  const notifButtonRef = useRef<HTMLButtonElement>(null);
  const notifDropdownRef = useRef<HTMLDivElement>(null);
  const markingRead = useRef(new Set<string>());
  const pathname = usePathname();
  const detailJob = exportJobs.find((job) => job.uuid === selectedExport?.uuid) ?? selectedExport;

  const hasActiveExport = useMemo(
    () => exportJobs.some((job) => job.status === "pending" || job.status === "processing"),
    [exportJobs],
  );

  const fetchExportJobs = useCallback(async (silent = false) => {
    if (!silent) {
      setIsLoadingExports(true);
    }
    try {
      const response = await api.get("/reports/export", {
        params: {
          per_page: 10,
          sort_by: "id",
          sort_direction: "desc",
        },
      });

      if (response.status === 200) {
        const items: ExportJobItem[] = response.data?.data?.data ?? [];
        setExportJobs(items);
        setUnreadCount(response.data?.unread_notifications_count ?? 0);
      }
    } catch (error) {
      console.error(error);
    } finally {
      if (!silent) {
        setIsLoadingExports(false);
      }
    }
  }, []);

  useEffect(() => {
    const handleExportStarted = (event: Event) => {
      const customEvent = event as CustomEvent<ExportJobItem>;
      const newJob = customEvent.detail;

      if (newJob?.uuid) {
        setExportJobs((prev) => {
          const exists = prev.some((item) => item.uuid === newJob.uuid);
          if (exists) return prev;
          return [
            {
              id: Date.now(),
              uuid: newJob.uuid,
              status: newJob.status || "pending",
              progress: newJob.progress ?? 0,
              filters: newJob.filters,
              created_at: newJob.created_at,
            },
            ...prev,
          ];
        });
      }

      setDropdownOpen(false);
      setNotifOpen(true);
      fetchExportJobs(true);
    };

    window.addEventListener("export-job-started", handleExportStarted);
    return () => {
      window.removeEventListener("export-job-started", handleExportStarted);
    };
  }, [fetchExportJobs]);

  useEffect(() => {
    if (user) {
      fetchExportJobs();
    }
  }, [user, fetchExportJobs]);

  const activeJobUuidsKey = useMemo(() => {
    return exportJobs
      .filter((job) => job.status === "pending" || job.status === "processing")
      .map((job) => job.uuid)
      .join(",");
  }, [exportJobs]);

  useEffect(() => {
    if (!activeJobUuidsKey) return;

    const activeUuids = activeJobUuidsKey.split(",");

    const interval = setInterval(async () => {
      try {
        const updates = await Promise.all(
          activeUuids.map(async (uuid) => {
            const res = await api.get(`/reports/export/${uuid}/status`);
            return res.status === 200 ? res.data : null;
          }),
        );

        setExportJobs((prev) =>
          prev.map((job) => {
            const updated = updates.find((u) => u && u.uuid === job.uuid);
            if (!updated) return job;

            return {
              ...job,
              status: updated.status,
              progress: updated.progress ?? job.progress,
              error_message: updated.error_message ?? job.error_message,
            };
          }),
        );

        if (updates.some((update) => update && update.status !== "pending" && update.status !== "processing")) {
          fetchExportJobs(true);
        }
      } catch (error) {
        console.error(error);
      }
    }, 3000);

    return () => clearInterval(interval);
  }, [activeJobUuidsKey, fetchExportJobs]);

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      const target = event.target as Node;

      if (
        buttonRef.current &&
        !buttonRef.current.contains(target) &&
        dropdownRef.current &&
        !dropdownRef.current.contains(target)
      ) {
        setDropdownOpen(false);
      }

      if (
        notifButtonRef.current &&
        !notifButtonRef.current.contains(target) &&
        notifDropdownRef.current &&
        !notifDropdownRef.current.contains(target)
      ) {
        setNotifOpen(false);
      }
    };

    document.addEventListener("mousedown", handleClickOutside);

    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
    };
  }, []);

  const handleToggleNotifDropdown = () => {
    const nextState = !notifOpen;
    setNotifOpen(nextState);
    if (nextState) {
      setDropdownOpen(false);
      fetchExportJobs(true);
    }
  };

  const handleMarkAsRead = async (job: ExportJobItem) => {
    if (job.notification?.read_at !== null || markingRead.current.has(job.uuid)) return;

    markingRead.current.add(job.uuid);
    try {
      const response = await api.patch(`/reports/export/${job.uuid}/read`);
      if (response.status === 200) {
        const readAt = new Date().toISOString();
        setExportJobs((prev) =>
          prev.map((item) =>
            item.uuid === job.uuid && item.notification
              ? {
                  ...item,
                  notification: { ...item.notification, read_at: readAt },
                }
              : item,
          ),
        );
        setUnreadCount((prev) => Math.max(0, prev - 1));
      }
    } catch (error) {
      console.error(error);
    } finally {
      markingRead.current.delete(job.uuid);
    }
  };

  const handleOpenExport = (job: ExportJobItem) => {
    setSelectedExport(job);
    setExportDetailsOpen(true);
    setDownloadError(null);
    setNotifOpen(false);
    void handleMarkAsRead(job);
  };

  const handleMarkAllAsRead = async () => {
    if (unreadCount === 0) return;

    try {
      const response = await api.patch("/reports/export/read-all");
      if (response.status === 200) {
        const nowIso = new Date().toISOString();
        setExportJobs((prev) =>
          prev.map((item) => ({
            ...item,
            notification: item.notification
              ? { ...item.notification, read_at: nowIso }
              : null,
          })),
        );
        setUnreadCount(0);
      }
    } catch (error) {
      console.error(error);
    }
  };

  const handleDownloadExport = async (job: ExportJobItem) => {
    if (job.status !== "completed" || downloadingUuid) return;

    setDownloadingUuid(job.uuid);
    setDownloadError(null);
    try {
      const statusResponse = await api.get(`/reports/export/${job.uuid}/status`);
      const signedUrl: string | null = statusResponse.data?.download_url;

      if (!signedUrl) {
        setDownloadError({ uuid: job.uuid, message: "The report is no longer available to download." });
        await fetchExportJobs(true);
        return;
      }

      const apiBase = new URL(api.defaults.baseURL ?? "/", window.location.origin);
      const downloadUrl = new URL(signedUrl, apiBase);
      const fileResponse = await api.get(downloadUrl.href, {
        responseType: "blob",
      });

      const blob = new Blob([fileResponse.data], {
        type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      });
      const url = window.URL.createObjectURL(blob);
      const link = document.createElement("a");
      const startDate = job.filters?.start_date ?? "report";
      const endDate = job.filters?.end_date ?? "export";
      link.href = url;
      link.download = job.file_name ?? `date-${startDate}, ${endDate}-reports.xlsx`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.URL.revokeObjectURL(url);

      await handleMarkAsRead(job);
    } catch (error) {
      console.error(error);
      setDownloadError({ uuid: job.uuid, message: "The download failed. Try again." });
      await fetchExportJobs(true);
    } finally {
      setDownloadingUuid(null);
    }
  };

  useEffect(() => {
    if (!user?.is_admin) return;

    const fetchPendingTickets = async () => {
      try {
        const response = await api.get("/tickets/pending-count");
        setPendingTicketCount(response.data.total_pending_tickets ?? 0);
      } catch (error) {
        console.error(error);
      }
    };

    fetchPendingTickets();
  }, [user?.is_admin, pathname]);

  const handleLogoutUser = () => {
    try {
      Swal.fire({
        title: "Are you sure?",
        text: "You will redirect to login page!",
        icon: "warning",
        showCancelButton: true,
        confirmButtonColor: "#3085d6",
        cancelButtonColor: "#d33",
        confirmButtonText: "Yes, logout!",
      }).then(async (result) => {
        if (result.isConfirmed) {
          await handleLogout();
        }
      });
      handleToggleDropdown();
    } catch (error) {
      console.error(error);
    }
  };

  const handleToggleDropdown = () => {
    const nextState = !dropDownOpen;
    setDropdownOpen(nextState);
    if (nextState) {
      setNotifOpen(false);
    }
  };

  const isActive = (path: string) => {
    return pathname === path;
  };

  const FILTERED_SIDEBAR_ITEMS = useMemo(() => {
    return sidebarData.filter((item) =>
      item.permissions.some((permission) =>
        user?.roles?.some((role: RoleType) => role?.name?.includes(permission)),
      ),
    );
  }, [sidebarData, user?.roles]);

  const getStatusBadge = (status: ExportJobItem["status"]) => {
    switch (status) {
      case "completed":
        return "bg-emerald-100 text-emerald-700";
      case "processing":
      case "pending":
        return "bg-cyan-100 text-[#17A2B8]";
      case "failed":
        return "bg-red-100 text-red-700";
      case "expired":
        return "bg-gray-200 text-gray-600";
      default:
        return "bg-gray-100 text-gray-700";
    }
  };

  return (
    <aside
      className={`bg-white shadow transition-all z-50 duration-300 ease-in-out overflow-hidden shrink-0 ${
        isSidebarOpen ? "w-64" : "w-20"
      }`}
    >
      <div className="p-4 flex items-center justify-center border-b border-gray-300 h-18">
        <div className="flex gap-1 items-center">
          <Image src="/logo.png" alt="Logo" width={60} height={60} />
          {isSidebarOpen && (
            <p className="font-bold text-gray-700">Job Order System</p>
          )}
        </div>
      </div>
      <nav className="p-1 overflow-y-auto h-[calc(100vh-80px)]">
        <ul className="space-y-2">
          {FILTERED_SIDEBAR_ITEMS.map((item, index) => (
            <Tooltip key={index}>
              <TooltipTrigger className="w-full">
                <li className="flex items-center w-full">
                  <Link
                    className={`relative flex items-center gap-4 hover:bg-blue-100 transition-all w-full ${
                      !isSidebarOpen && "justify-center"
                    } p-3 rounded-lg text-blue-700 ${
                      isActive(item.href) && "bg-blue-100"
                    }`}
                    href={item.href}
                  >
                    <item.icon className="w-6 h-6 text-center shrink-0" />
                    {isSidebarOpen && (
                      <span className="whitespace-nowrap flex-1 text-left">
                        {item.name}
                      </span>
                    )}

                    {item.href === "/tickets" &&
                      user?.is_admin &&
                      pendingTicketCount > 0 && (
                        <span
                          className={`${
                            isSidebarOpen
                              ? "ml-auto px-2 py-0.5 text-xs"
                              : "absolute top-1.5 right-1.5 px-1.5 py-0.5 text-[10px] leading-none"
                          } font-bold text-white bg-red-600 rounded-full`}
                        >
                          {pendingTicketCount}
                        </span>
                      )}
                  </Link>
                </li>
              </TooltipTrigger>
              <Activity mode={isSidebarOpen ? "hidden" : "visible"}>
                <TooltipContent side={"right"}>
                  <p>{item.name}</p>
                </TooltipContent>
              </Activity>
            </Tooltip>
          ))}
        </ul>
      </nav>
      <div
        className={`absolute top-0 transition-all shadow duration-300 z-50 ease-in-out right-0 p-4 bg-white ${
          isSidebarOpen ? "left-64.25" : "left-20.25"
        }`}
      >
        <div className="flex items-center">
          <button
            className="p-1 rounded-lg hover:bg-gray-200"
            type="button"
            onClick={handleToggleSidebar}
          >
            <FaBars className="text-xl text-gray-400" />
          </button>
          <div className="flex items-center justify-end w-full gap-3 relative">
            <div className="relative">
              <button
                type="button"
                ref={notifButtonRef}
                onClick={handleToggleNotifDropdown}
                aria-label="Export notifications"
                className="relative p-2.5 rounded-full hover:bg-gray-100 text-gray-600 transition-colors"
              >
                {hasActiveExport && (
                  <span
                    aria-hidden="true"
                    className="absolute top-1 left-1 flex h-2.5 w-2.5"
                  >
                    <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-[#17A2B8] opacity-75" />
                    <span className="relative inline-flex h-2.5 w-2.5 rounded-full bg-[#17A2B8] ring-2 ring-white" />
                  </span>
                )}
                <FaBell className="text-lg" />
                {unreadCount > 0 && (
                  <span className="absolute -top-0.5 -right-0.5 min-w-5 h-5 px-1 rounded-full bg-[#17A2B8] text-white text-[11px] font-bold flex items-center justify-center">
                    {unreadCount > 99 ? "99+" : unreadCount}
                  </span>
                )}
              </button>

              {notifOpen && (
                <div
                  ref={notifDropdownRef}
                  className="absolute top-14 right-0 w-96 max-w-[92vw] rounded-lg bg-white shadow-lg border border-gray-300 z-99999 overflow-hidden"
                >
                  <div className="flex items-center justify-between px-4 py-3 border-b border-gray-200 bg-gray-50">
                    <div className="flex items-center gap-2">
                      <span className="font-bold text-sm text-gray-800">
                        Report Exports
                      </span>
                      {unreadCount > 0 && (
                        <span className="text-xs font-semibold px-2 py-0.5 rounded-full bg-[#17A2B8]/15 text-[#17A2B8]">
                          {unreadCount} unread
                        </span>
                      )}
                    </div>
                    {unreadCount > 0 && (
                      <button
                        type="button"
                        onClick={handleMarkAllAsRead}
                        className="flex items-center gap-1 text-xs font-semibold text-[#17A2B8] hover:underline"
                      >
                        <FaCheckDouble className="text-xs" />
                        <span>Mark all read</span>
                      </button>
                    )}
                  </div>

                  <div className="max-h-96 overflow-y-auto divide-y divide-gray-200">
                    {isLoadingExports ? (
                      <div className="p-6 text-center text-sm text-gray-500 flex items-center justify-center gap-2">
                        <FaSpinner className="animate-spin text-[#17A2B8]" />
                        <span>Loading exports...</span>
                      </div>
                    ) : exportJobs.length === 0 ? (
                      <div className="p-6 text-center text-sm text-gray-500">
                        No export reports found.
                      </div>
                    ) : (
                      Object.entries(
                        exportJobs.reduce<Record<string, typeof exportJobs>>(
                          (groups, job) => {
                            const parsedDate = job.created_at
                              ? new Date(job.created_at)
                              : null;
                            const groupKey =
                              parsedDate && !Number.isNaN(parsedDate.getTime())
                                ? parsedDate.toLocaleDateString("en-US", {
                                    month: "short",
                                    day: "numeric",
                                    year: "numeric",
                                  })
                                : "Other";

                            if (!groups[groupKey]) {
                              groups[groupKey] = [];
                            }
                            groups[groupKey].push(job);
                            return groups;
                          },
                          {},
                        ),
                      ).map(([dateLabel, jobs]) => (
                        <div key={dateLabel} className="divide-y divide-gray-200">
                          <div className="px-3.5 py-2 bg-gray-50/90 flex items-center gap-2 text-[11px] font-medium text-gray-400">
                            <span className="h-px flex-1 bg-gray-200" />
                            <span className="shrink-0">{dateLabel}</span>
                            <span className="h-px flex-1 bg-gray-200" />
                          </div>

                          {jobs.map((job) => {
                            const unread = job.notification?.read_at === null;
                            const filterDetails = getExportFilters(job)
                              .map(({ label, value }) => `${label}: ${value}`)
                              .join(" · ");

                            return (
                              <div
                                key={job.uuid}
                                className={`p-3.5 transition-colors ${
                                  unread
                                    ? "bg-cyan-50/60 hover:bg-cyan-50"
                                    : "bg-white hover:bg-gray-50"
                                }`}
                              >
                                <button
                                  type="button"
                                  aria-haspopup="dialog"
                                  onClick={() => handleOpenExport(job)}
                                  className="group flex w-full items-start justify-between gap-2 rounded text-left focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-cyan-600"
                                >
                                  <span className="min-w-0 flex-1">
                                    <span className="flex items-center gap-2">
                                      {unread && (
                                        <span className="w-2 h-2 rounded-full bg-[#17A2B8] shrink-0" />
                                      )}
                                      <span className="truncate text-sm font-semibold text-gray-800 group-hover:underline">
                                        {getExportDateRange(job) ?? "Report Export"}
                                      </span>
                                    </span>
                                    <span className="mt-0.5 block wrap-anywhere text-xs text-gray-500">
                                      {filterDetails || "No additional filters"}
                                    </span>
                                  </span>
                                  <span
                                    className={`text-[11px] font-semibold px-2 py-0.5 rounded-full capitalize shrink-0 ${getStatusBadge(
                                      job.status,
                                    )}`}
                                  >
                                    {job.status}
                                  </span>
                                </button>

                                {(job.status === "pending" ||
                                  job.status === "processing") && (
                                  <div className="mt-2.5">
                                    <div className="flex justify-between text-[11px] text-gray-600 mb-1">
                                      <span>Generating Excel file...</span>
                                      <span className="font-semibold">
                                        {job.progress}%
                                      </span>
                                    </div>
                                    <div className="w-full h-1.5 bg-gray-200 rounded-full overflow-hidden">
                                      <div
                                        className="h-full bg-[#17A2B8] transition-all duration-300"
                                        style={{ width: `${job.progress}%` }}
                                      />
                                    </div>
                                  </div>
                                )}

                                {job.status === "failed" && (
                                  <p className="mt-2 text-xs text-red-600 flex items-center gap-1.5">
                                    <FaExclamationCircle className="shrink-0" />
                                    <span>
                                      {job.error_message ||
                                        "Export processing failed."}
                                    </span>
                                  </p>
                                )}

                                {downloadError?.uuid === job.uuid && (
                                  <p role="alert" className="mt-2 text-xs text-red-700">
                                    {downloadError.message}
                                  </p>
                                )}

                                {job.status === "completed" && job.file_exists !== false && (
                                  <div className="mt-2.5 flex items-center justify-end">
                                    <button
                                      type="button"
                                      disabled={downloadingUuid !== null}
                                      onClick={() => handleDownloadExport(job)}
                                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-semibold text-white bg-[#17A2B8] hover:bg-[#138496] disabled:opacity-50 transition-colors"
                                    >
                                      {downloadingUuid === job.uuid ? (
                                        <>
                                          <FaSpinner className="animate-spin" />
                                          <span>Downloading...</span>
                                        </>
                                      ) : (
                                        <>
                                          <FaDownload />
                                          <span>Download</span>
                                        </>
                                      )}
                                    </button>
                                  </div>
                                )}
                              </div>
                            );
                          })}
                        </div>
                      ))
                    )}
                  </div>
                </div>
              )}
            </div>

            <Button
              type="button"
              onClick={handleToggleDropdown}
              ref={buttonRef}
              className="ml-3 rounded-full w-10 h-10 flex items-center justify-center bg-gray-300 font-bold hover:no-underline"
              variant={"link"}
            >
              {acronymName(user?.name)}
            </Button>
            {dropDownOpen && (
              <div
                className="absolute top-14 rounded-lg right-0 min-w-1/5 bg-white shadow-md border border-gray-300 z-99999"
                ref={dropdownRef}
              >
                <div className="flex flex-col relative">
                  <div className="absolute -top-2 -rotate-45 right-3 w-0 h-0 border-l-16 border-t-16 border-l-transparent border-t-gray-200"></div>
                  <div className="p-3 hover:bg-gray-100 rounded-lg">
                    <div className="flex gap-2 items-center">
                      <div className="rounded-full w-10 h-10 flex items-center justify-center bg-gray-300 font-bold">
                        {acronymName(user?.name)}
                      </div>
                      <div>
                        <p className="font-bold text-gray-600">{user?.name}</p>
                        <p className="text-sm text-gray-500 truncate">
                          {user?.email}
                        </p>
                      </div>
                    </div>
                  </div>
                  <hr className="text-gray-300" />
                  <div className="p-3 hover:bg-gray-100 rounded-lg">
                    <Button
                      type="button"
                      onClick={handleLogoutUser}
                      variant={"destructive"}
                      className="p-0 text-sm font-semibold text-gray-600 w-full text-left"
                    >
                      <span className="flex items-center gap-2">
                        <FaSignOutAlt />
                        <span>Logout</span>
                      </span>
                    </Button>
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>

      <Dialog.Root
        open={exportDetailsOpen}
        onOpenChange={setExportDetailsOpen}
        onOpenChangeComplete={(open) => {
          if (!open) setSelectedExport(null);
        }}
      >
        <Dialog.Portal>
          <Dialog.Backdrop className="fixed inset-0 z-100000 bg-black/40" />
          {detailJob && (
            <Dialog.Popup
              finalFocus={notifButtonRef}
              className="fixed top-1/2 left-1/2 z-100001 max-h-[calc(100dvh-2rem)] w-[calc(100%-2rem)] max-w-lg -translate-x-1/2 -translate-y-1/2 overflow-y-auto rounded-xl bg-white p-6 shadow-xl"
            >
              <div className="flex items-start justify-between gap-4">
                <div className="min-w-0">
                  <Dialog.Title className="text-lg font-semibold text-gray-900">
                    Export details
                  </Dialog.Title>
                  <Dialog.Description className="mt-1 text-sm text-gray-600">
                    {getExportDateRange(detailJob) ?? "Job order report"}
                  </Dialog.Description>
                </div>
                <span className={`rounded-full px-2 py-0.5 text-xs font-semibold capitalize ${getStatusBadge(detailJob.status)}`}>
                  {detailJob.status}
                </span>
              </div>

              <dl className="mt-5 grid grid-cols-[auto_minmax(0,1fr)] gap-x-5 gap-y-2 border-y border-gray-200 py-4 text-sm">
                {getExportFilters(detailJob).map(({ label, value }) => (
                  <div key={label} className="contents">
                    <dt className="text-gray-600">{label}</dt>
                    <dd className="wrap-anywhere font-medium text-gray-900">{value}</dd>
                  </div>
                ))}
                {detailJob.file_name && (
                  <>
                    <dt className="text-gray-600">File name</dt>
                    <dd className="wrap-anywhere font-medium text-gray-900">{detailJob.file_name}</dd>
                  </>
                )}
                {(detailJob.status === "pending" || detailJob.status === "processing") && (
                  <>
                    <dt className="text-gray-600">Progress</dt>
                    <dd className="font-medium text-gray-900">{detailJob.progress}%</dd>
                  </>
                )}
              </dl>

              {detailJob.status === "failed" && (
                <p className="mt-4 text-sm text-red-700">{detailJob.error_message || "Export processing failed."}</p>
              )}
              {detailJob.status === "expired" && (
                <p className="mt-4 text-sm text-gray-600">This report has expired.</p>
              )}
              {detailJob.status === "completed" && detailJob.file_exists === false && (
                <p className="mt-4 text-sm text-gray-600">The report file is unavailable.</p>
              )}
              {downloadError?.uuid === detailJob.uuid && (
                <p role="alert" className="mt-4 text-sm text-red-700">{downloadError.message}</p>
              )}

              <div className="mt-5 flex flex-wrap justify-end gap-2">
                <Dialog.Close render={<Button variant="outline" />}>Close</Dialog.Close>
                {detailJob.status === "completed" && detailJob.file_exists !== false && (
                  <Button
                    type="button"
                    className="bg-[#17A2B8] text-white hover:bg-[#138496]"
                    disabled={downloadingUuid !== null}
                    onClick={() => handleDownloadExport(detailJob)}
                  >
                    {downloadingUuid === detailJob.uuid ? <FaSpinner className="animate-spin" /> : <FaDownload />}
                    {downloadingUuid === detailJob.uuid ? "Downloading..." : "Download Excel"}
                  </Button>
                )}
              </div>
            </Dialog.Popup>
          )}
        </Dialog.Portal>
      </Dialog.Root>
    </aside>
  );
}