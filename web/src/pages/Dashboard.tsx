import { useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { DayPicker, type DateRange } from 'react-day-picker';
import {
  Area,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ComposedChart,
  Line,
  LineChart,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { AppSidebar } from '../components/common/AppSidebar';
import { useMediaQuery } from '../hooks/useMediaQuery';
import { TablePagination } from '../components/common/TablePagination';
import { deliveryDashboardApi, type DeliveryDashboardResponse } from '../service/deliveryDashboard';
import { buildDailyCsvRows, downloadCsv } from '../components/dashboard/dashboardCsv';
import { ReasonCountChart } from '../components/dashboard/ReasonCountChart';

const tooltipStyle = { borderRadius: 10, border: '1px solid #e2e8f0', boxShadow: '0 8px 24px rgba(15,23,42,.08)', fontSize: 12 };

const utcTimeFormat: Intl.DateTimeFormatOptions = { timeZone: 'UTC', hour: '2-digit', minute: '2-digit', hour12: false };
const utcDateTimeFormat: Intl.DateTimeFormatOptions = { timeZone: 'UTC', dateStyle: 'medium', timeStyle: 'medium' };

function formatUtcTime(value: string | Date) {
  return new Intl.DateTimeFormat('en-US', utcTimeFormat).format(new Date(value));
}

function formatUtcDateTime(value: string | Date) {
  return new Intl.DateTimeFormat('en-US', utcDateTimeFormat).format(new Date(value));
}

function currentUtcDate() {
  return new Date().toISOString().slice(0, 10);
}

function isValidDate(value: string | null): value is string {
  if (!value || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const parsed = new Date(`${value}T00:00:00.000Z`);
  return !Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value;
}

function parseDateInput(value: string | null) {
  if (!isValidDate(value)) return undefined;
  const [year, month, day] = value.split('-').map(Number);
  return new Date(year, month - 1, day);
}

function formatDateInput(value: Date) {
  const year = value.getFullYear();
  const month = String(value.getMonth() + 1).padStart(2, '0');
  const day = String(value.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function formatDateLabel(start: string, end: string) {
  const formatter = new Intl.DateTimeFormat('en-US', { timeZone: 'UTC', dateStyle: 'medium' });
  const from = formatter.format(new Date(`${start}T00:00:00Z`));
  const to = formatter.format(new Date(`${end}T00:00:00Z`));
  return start === end ? from : `${from} – ${to}`;
}

function formatNumber(value: number) {
  return new Intl.NumberFormat('en-US', { notation: 'compact', maximumFractionDigits: 1 }).format(value);
}

function formatHourlyTooltip(value: unknown, name: unknown) {
  const metric = String(name ?? '').toLowerCase();
  const displayValue = typeof value === 'string' || typeof value === 'number' ? value : '';
  if (metric === 'ipm' || metric.includes('ipm')) return [`${Number(displayValue).toFixed(2)} IPM`, String(name ?? 'IPM')];
  if (metric === 'impressions') return [formatNumber(Number(displayValue)), 'Impressions'];
  if (metric === 'bid responses' || metric === 'bidresponses') return [formatNumber(Number(displayValue)), 'Bid responses'];
  if (metric === 'bid rate' || metric === 'bidrate') return [`${Number(displayValue).toFixed(2)}%`, 'Bid rate'];
  if (metric === 'win rate' || metric === 'winrate') return [`${Number(displayValue).toFixed(2)}%`, 'Win rate'];
  return [displayValue, String(name ?? '')];
}

function MetricCard({ label, value, source, condition, icon, tone }: { label: string; value: string; source: string; condition: string; icon: string; tone: string }) {
  return (
    <article className="rounded-xl border border-slate-200/80 bg-white p-5 shadow-[0_8px_28px_-22px_rgba(15,23,42,.28)]">
      <div className="flex items-start justify-between">
        <p className="text-[10px] font-bold uppercase tracking-[.16em] text-slate-500">{label}</p>
        <span className={`material-symbols-outlined rounded-lg p-2 text-lg ${tone}`}>{icon}</span>
      </div>
      <p className="mt-3 text-2xl font-black tracking-tight text-slate-900">{value}</p>
      <p className="mt-2 text-[11px] leading-4 text-slate-500"><span className="block">Source: {source}</span><span className="block">Condition: {condition}</span></p>
    </article>
  );
}

export default function Dashboard() {
  const [searchParams, setSearchParams] = useSearchParams();
  const isWideScreen = useMediaQuery('(min-width: 640px)');
  const startDate = isValidDate(searchParams.get('startDate')) ? searchParams.get('startDate')! : (isValidDate(searchParams.get('date')) ? searchParams.get('date')! : currentUtcDate());
  const endDate = isValidDate(searchParams.get('endDate')) ? searchParams.get('endDate')! : startDate;
  const selectedDateLabel = useMemo(() => formatDateLabel(startDate, endDate), [endDate, startDate]);
  const dateRange = useMemo<DateRange>(() => ({
    from: parseDateInput(startDate),
    to: startDate === endDate ? undefined : parseDateInput(endDate),
  }), [endDate, startDate]);
  const [draftDateRange, setDraftDateRange] = useState<DateRange | undefined>(dateRange);
  const [autoRefresh, setAutoRefresh] = useState(true);
  const [lastUpdated, setLastUpdated] = useState<Date | null>(null);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [refreshNotice, setRefreshNotice] = useState<string | null>(null);
  const [dashboard, setDashboard] = useState<DeliveryDashboardResponse | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [isDatePickerOpen, setIsDatePickerOpen] = useState(false);
  const [isRefreshPickerOpen, setIsRefreshPickerOpen] = useState(false);
  const [refreshDate, setRefreshDate] = useState(startDate);
  const [creativePage, setCreativePage] = useState(1);
  const dateRangeStartRef = useRef(false);
  const datePickerRef = useRef<HTMLDivElement | null>(null);
  const refreshPickerRef = useRef<HTMLDivElement | null>(null);
  const selectedFilterIdParam = searchParams.get('filterId');
  const selectedFilterId = selectedFilterIdParam && /^\d+$/.test(selectedFilterIdParam) ? Number(selectedFilterIdParam) : undefined;
  const selectedLineItemIdParam = searchParams.get('lineItemId') || undefined;
  const requestKey = JSON.stringify([startDate, endDate, selectedFilterId, selectedLineItemIdParam]);
  const [loadedRequestKey, setLoadedRequestKey] = useState<string | null>(null);
  const canDownloadDaily = selectedFilterId !== undefined && loadedRequestKey === requestKey && !loadError && !!dashboard?.hourly.length;
  const chartData = dashboard?.hourly.map((point) => ({ ...point, time: formatUtcTime(point.time) })) ?? [];
  const bidPriceLineItems = Array.from(new Set(dashboard?.bidPrices.map((point) => point.lineItemId) ?? []));
  const bidPriceChartData = Array.from((dashboard?.bidPrices ?? []).reduce((byTime, point) => {
    const row = byTime.get(point.time) ?? { time: formatUtcTime(point.time) };
    row[point.lineItemId] = point.priceUSD;
    byTime.set(point.time, row);
    return byTime;
  }, new Map<string, Record<string, string | number>>()).values());
  const bidReasonChartData = dashboard?.bidReasonCounts?.map((point) => {
    const total = point.bid + point.noBid;
    return {
      ...point,
      time: formatUtcTime(point.time),
      bidPercentage: total ? (point.bid / total) * 100 : 0,
      noBidPercentage: total ? (point.noBid / total) * 100 : 0,
    };
  }) ?? [];
  const liveCreativeData = dashboard?.creative || [];
  const creativePageSize = 10;
  const creativeTotalPages = Math.max(1, Math.ceil(liveCreativeData.length / creativePageSize));
  const pagedCreativeData = liveCreativeData.slice((creativePage - 1) * creativePageSize, creativePage * creativePageSize);
  const liveImpressionCompare = dashboard?.comparison.map((point) => ({ ...point, time: formatUtcTime(point.time) })) ?? [];
  const liveFunnelData = dashboard ? [
    ...(dashboard.bidMetricsEnabled ? [
      { name: 'Bid requests', value: dashboard.metrics.bidRequests, color: '#2563eb' },
      { name: 'Bids returned', value: dashboard.metrics.bids, color: '#14b8a6' },
    ] : []),
    { name: 'Impressions', value: dashboard.metrics.impressions, color: '#f59e0b' },
  ] : [];

  useEffect(() => {
    setRefreshDate(startDate);
  }, [startDate]);

  useEffect(() => {
    setCreativePage(1);
  }, [startDate, endDate, selectedFilterId]);

  useEffect(() => {
    if (!isDatePickerOpen) setDraftDateRange(dateRange);
  }, [dateRange, isDatePickerOpen]);

  useEffect(() => {
    let alive = true;
    const load = async () => {
      try {
        const payload = await deliveryDashboardApi.get(startDate, endDate, selectedFilterId, selectedLineItemIdParam);
        if (!alive) return;
        setDashboard(payload);
        setLoadedRequestKey(requestKey);
        setLoadError(null);
        if (payload.lastUpdated) setLastUpdated(new Date(payload.lastUpdated));
      } catch (error) {
        if (alive) setLoadError(error instanceof Error ? error.message : 'Failed to load Athena metrics');
      }
    };
    void load();
    if (!autoRefresh) return () => { alive = false; };
    const timer = window.setInterval(load, 60_000);
    return () => { alive = false; window.clearInterval(timer); };
  }, [autoRefresh, startDate, endDate, selectedFilterId, selectedLineItemIdParam, requestKey]);

  const totalToday = dashboard?.metrics.impressions ?? 0;
  const liveIpm = dashboard ? dashboard.metrics.ipm.toFixed(2) : '—';
  const liveBidRate = dashboard && dashboard.metrics.bidRequests ? `${((dashboard.metrics.bids / dashboard.metrics.bidRequests) * 100).toFixed(2)}%` : '—';
  const metricDetail = (metric: 'impressions' | 'installs' | 'bidRequests') => {
    if (!dashboard) return { source: 'Loading', condition: 'Loading' };
    const provider = metric === 'installs' ? 'Elasticsearch' : 'Athena';
    const sourceName = dashboard.dataSources[metric].replace(/^(?:(?:Athena|Elasticsearch) · )+/, '');
    return {
      source: `${provider} · ${sourceName}`,
      condition: dashboard.queryConditions[metric],
    };
  };

  function refresh() {
    setIsRefreshing(true);
    setRefreshNotice(`Refresh task submitted for ${refreshDate}…`);
    void deliveryDashboardApi.refresh(refreshDate).then(() => {
      setIsRefreshing(false);
      setRefreshNotice('Refresh completed');
      window.location.reload();
    }).catch((error) => {
      setIsRefreshing(false);
      setLoadError(error instanceof Error ? error.message : 'Failed to queue Athena refresh');
      setRefreshNotice(null);
    });
  }

  function downloadCreatives() {
    const header = ['Creative', 'IPM', 'Impressions', 'Installs'];
    const rows = liveCreativeData.map((item) => [item.creative, item.ipm.toFixed(2), item.impressions, item.installs]);
    downloadCsv([header, ...rows], `creatives-by-ipm-${startDate}${startDate === endDate ? '' : `-to-${endDate}`}.csv`);
  }

  function downloadDaily() {
    if (!dashboard || !canDownloadDaily) return;
    const lineItemSuffix = dashboard.selectedLineItemId ? `-line-item-${encodeURIComponent(dashboard.selectedLineItemId)}` : '';
    downloadCsv(buildDailyCsvRows(dashboard), `delivery-daily-${startDate}${startDate === endDate ? '' : `-to-${endDate}`}-strategy-${dashboard.selectedFilterId}${lineItemSuffix}.csv`);
  }

  const selectedDateValue = new Date(`${startDate}T00:00:00Z`);
  const rangeDays = Math.max(1, Math.round((new Date(`${endDate}T00:00:00Z`).getTime() - selectedDateValue.getTime()) / 86_400_000) + 1);
  const previousDateValue = new Date(selectedDateValue.getTime() - rangeDays * 86_400_000);
  const previousDateEnd = new Date(previousDateValue.getTime() + (rangeDays - 1) * 86_400_000);
  const previousDateLabel = formatDateLabel(formatDateInput(previousDateValue), formatDateInput(previousDateEnd));

  return (
    <div className="flex min-h-screen overflow-x-hidden bg-[#f7f9fb] text-slate-900 antialiased">
      <AppSidebar activeItem="dashboard" ariaLabel="Dashboard Navigation" />
      {refreshNotice ? <div role="status" className="fixed right-5 top-5 z-50 flex items-center gap-2 rounded-lg border border-blue-200 bg-white px-4 py-3 text-xs font-semibold text-slate-700 shadow-lg shadow-slate-900/10"><span className="material-symbols-outlined text-base text-blue-600">{refreshNotice === 'Refresh completed' ? 'check_circle' : 'sync'}</span>{refreshNotice}</div> : null}
      <main className="relative flex min-h-screen min-w-0 flex-1 flex-col lg:ml-64">
        <header className="sticky top-0 z-20 flex min-h-16 flex-wrap items-center justify-between gap-3 border-b border-slate-200/70 bg-white py-3 pl-16 pr-4 lg:px-8">
          <div>
            <p className="text-[10px] font-bold uppercase tracking-[.18em] text-blue-700">Campaign intelligence</p>
            <h1 className="text-lg font-bold tracking-tight text-slate-900 sm:text-xl">Delivery Overview</h1>
          </div>
          <div className="flex flex-wrap items-center gap-2 sm:gap-3">
            <span className="hidden text-xs text-slate-400 md:inline">Updated {lastUpdated ? `${formatUtcTime(lastUpdated)} UTC` : '—'}</span>
            <button type="button" onClick={() => setAutoRefresh((value) => !value)} className={`flex items-center gap-2 rounded-lg border px-3 py-2 text-xs font-semibold transition ${autoRefresh ? 'border-emerald-200 bg-emerald-50 text-emerald-700' : 'border-slate-200 bg-white text-slate-500'}`}>
              <span className={`h-1.5 w-1.5 rounded-full ${autoRefresh ? 'bg-emerald-500' : 'bg-slate-300'}`} /> <span className="hidden sm:inline">Auto refresh</span> {autoRefresh ? 'on' : 'off'}
            </button>
            <div className="relative flex items-center gap-2" ref={refreshPickerRef}>
              <button type="button" onClick={() => setIsRefreshPickerOpen((value) => !value)} disabled={isRefreshing} title="Choose a date to refresh" aria-label="Choose a date to refresh" className="flex items-center gap-2 rounded-lg bg-blue-700 px-3 py-2 text-xs font-semibold text-white transition hover:bg-blue-800 disabled:opacity-60"><span className="material-symbols-outlined text-sm">{isRefreshing ? 'progress_activity' : 'refresh'}</span><span className="hidden sm:inline">Refresh selected date</span></button>
              {isRefreshPickerOpen ? <div className="absolute right-0 top-11 z-30 w-56 rounded-xl border border-slate-200 bg-white p-3 shadow-xl">
                <label className="text-[10px] font-bold uppercase tracking-wide text-slate-500">Date to refresh</label>
                <input type="date" value={refreshDate} max={currentUtcDate()} onChange={(event) => setRefreshDate(event.target.value)} className="mt-2 w-full rounded-md border border-slate-200 px-2 py-1.5 text-xs font-semibold text-slate-800" />
                <button type="button" onClick={() => { setIsRefreshPickerOpen(false); refresh(); }} disabled={!isValidDate(refreshDate) || isRefreshing} className="mt-3 w-full rounded-md bg-blue-700 px-3 py-2 text-xs font-semibold text-white disabled:opacity-50">Refresh {refreshDate}</button>
              </div> : null}
            </div>
          </div>
        </header>

        <div className="flex-1 space-y-6 overflow-y-auto p-4 lg:p-8">
          <section className="flex flex-wrap items-end justify-between gap-4">
            <div><p className="mt-1 text-sm text-slate-500">Aggregated from impression, install and bidding streams.</p>{loadError ? <p className="mt-2 text-xs font-semibold text-rose-600">Athena unavailable: {loadError}</p> : dashboard ? <p className="mt-2 text-xs font-semibold text-emerald-600">Live Athena data · {dashboard.lastUpdated ? `${formatUtcDateTime(dashboard.lastUpdated)} UTC` : 'waiting for first aggregation'}</p> : <p className="mt-2 text-xs font-semibold text-amber-600">Loading Athena aggregates…</p>}</div>
            <div className="flex flex-wrap items-center gap-2">
              <button type="button" onClick={downloadDaily} disabled={!canDownloadDaily} title="Download daily totals for the selected filters (UTC)" className="flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-600 shadow-sm transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50"><span className="material-symbols-outlined text-sm" aria-hidden="true">download</span>Download daily CSV</button>
              <label className="flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-600 shadow-sm"><span>Strategy</span><select value={selectedFilterIdParam ?? ''} onChange={(event) => { const next: { startDate: string; endDate: string; filterId?: string } = { startDate, endDate }; if (event.target.value) next.filterId = event.target.value; setSearchParams(next, { replace: true }); }} className="border-0 bg-transparent p-0 pr-5 text-xs font-semibold text-slate-800 outline-none focus:ring-0"><option value="">Select a Strategy</option>{(dashboard?.filters ?? []).map((id) => <option key={id} value={id}>{dashboard?.filterLabels?.[id] ?? `Click URL ${id}`}</option>)}</select></label>
              {selectedFilterId !== undefined ? <label className="flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-600 shadow-sm"><span>Line Item</span><select value={selectedLineItemIdParam ?? ''} onChange={(event) => { const next: { startDate: string; endDate: string; filterId?: string; lineItemId?: string } = { startDate, endDate, filterId: selectedFilterIdParam || undefined }; if (event.target.value) next.lineItemId = event.target.value; setSearchParams(next, { replace: true }); }} className="max-w-52 border-0 bg-transparent p-0 pr-5 text-xs font-semibold text-slate-800 outline-none focus:ring-0"><option value="">All Line Items</option>{(dashboard?.lineItems ?? []).map((item) => <option key={item.id} value={item.id}>{item.label}</option>)}</select></label> : null}
              <div className="relative" ref={datePickerRef}>
                <button type="button" onClick={() => { setIsDatePickerOpen((value) => { if (!value) { setDraftDateRange(undefined); dateRangeStartRef.current = false; } return !value; }); }} className="flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-600 shadow-sm"><span className="material-symbols-outlined text-sm">calendar_today</span><span className="truncate">Date: {selectedDateLabel}</span><span className="material-symbols-outlined text-sm">{isDatePickerOpen ? 'expand_less' : 'expand_more'}</span></button>
                {isDatePickerOpen ? <div className="absolute left-0 top-10 z-30 max-w-[calc(100vw-2rem)] overflow-x-auto rounded-xl border border-slate-200 bg-white p-3 shadow-xl sm:left-auto sm:right-0">
                  <DayPicker mode="range" numberOfMonths={isWideScreen ? 2 : 1} selected={draftDateRange} disabled={{ after: new Date() }} onSelect={(range: DateRange | undefined) => {
                    if (!dateRangeStartRef.current && range?.from) {
                      dateRangeStartRef.current = true;
                      setDraftDateRange({ from: range.from, to: undefined });
                      return;
                    }
                    setDraftDateRange(range);
                    if (!range?.from || !range.to) return;
                    const next: { startDate: string; endDate: string; filterId?: string; lineItemId?: string } = { startDate: formatDateInput(range.from), endDate: formatDateInput(range.to) };
                    if (selectedFilterIdParam) next.filterId = selectedFilterIdParam;
                    if (selectedLineItemIdParam) next.lineItemId = selectedLineItemIdParam;
                    setSearchParams(next, { replace: true });
                    setIsDatePickerOpen(false);
                    dateRangeStartRef.current = false;
                  }} />
                </div> : null}
              </div>
            </div>
          </section>

          {selectedFilterId === undefined ? <div className="flex min-h-56 items-center justify-center rounded-xl border border-dashed border-slate-300 bg-white text-sm font-semibold text-slate-500">Select a Click URL ID to view delivery data.</div> : <>
          <section className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-4">
            <MetricCard label="Impressions · selected range" value={dashboard ? formatNumber(totalToday) : '—'} {...metricDetail('impressions')} icon="visibility" tone="bg-blue-50 text-blue-600" />
            <MetricCard label="IPM · selected range" value={liveIpm} {...metricDetail('installs')} icon="speed" tone="bg-teal-50 text-teal-600" />
            {dashboard?.bidMetricsEnabled ? <MetricCard label="Bid response rate" value={liveBidRate} source="Athena" condition="bid responses ÷ bid requests" icon="gavel" tone="bg-amber-50 text-amber-600" /> : null}
            {dashboard?.bidMetricsEnabled ? <MetricCard label="Bid requests · selected range" value={formatNumber(dashboard.metrics.bidRequests)} {...metricDetail('bidRequests')} icon="campaign" tone="bg-violet-50 text-violet-600" /> : null}
          </section>

          <section className="grid grid-cols-1 gap-6 xl:grid-cols-5">
            <article className="rounded-xl border border-slate-200/80 bg-white p-5 xl:col-span-3">
              <div className="flex flex-wrap items-start justify-between gap-3"><div><h3 className="text-sm font-bold text-slate-900">IPM by hour</h3></div><div className="flex flex-wrap items-center gap-4 text-xs text-slate-500"><span className="flex items-center gap-1.5"><i className="h-2 w-2 rounded-full bg-blue-600" />{selectedDateLabel} IPM</span><span className="flex items-center gap-1.5"><i className="h-2 w-2 rounded-full bg-slate-400" />{previousDateLabel} IPM</span>{dashboard?.bidMetricsEnabled ? <span className="flex items-center gap-1.5"><i className="h-2 w-2 rounded-full bg-teal-500" />Bid rate</span> : null}<span className="flex items-center gap-1.5"><i className="h-2 w-2 rounded-full bg-amber-500" />Impressions</span></div></div>
              <div className="mt-5 h-[270px] w-full"><ResponsiveContainer width="100%" height="100%"><ComposedChart data={chartData} barCategoryGap="25%" margin={{ top: 8, right: 4, left: -22, bottom: 0 }}><CartesianGrid stroke="#eef2f6" vertical={false} /><XAxis dataKey="time" tick={{ fontSize: 10, fill: '#94a3b8' }} tickLine={false} axisLine={false} /><YAxis yAxisId="impressions" tick={{ fontSize: 10, fill: '#94a3b8' }} tickLine={false} axisLine={false} tickFormatter={(value) => formatNumber(Number(value))} /><YAxis yAxisId="ipm" orientation="right" hide /><YAxis yAxisId="rate" orientation="right" hide /><Tooltip contentStyle={tooltipStyle} formatter={formatHourlyTooltip} /><Bar yAxisId="impressions" dataKey="impressions" name="Impressions" fill="#f59e0b" radius={[3, 3, 0, 0]} /><Area yAxisId="ipm" type="monotone" dataKey="ipm" name={`${selectedDateLabel} IPM`} stroke="#2563eb" fill="#dbeafe" fillOpacity={0.7} strokeWidth={2.5} /><Line yAxisId="ipm" type="monotone" dataKey="previousIpm" name={`${previousDateLabel} IPM`} stroke="#94a3b8" strokeWidth={2} strokeDasharray="5 4" dot={false} />{dashboard?.bidMetricsEnabled ? <Line yAxisId="rate" type="monotone" dataKey="bidRate" name="Bid rate" stroke="#14b8a6" strokeWidth={2} dot={false} /> : null}</ComposedChart></ResponsiveContainer></div>
            </article>

            {dashboard?.winRateEnabled ? <article className="rounded-xl border border-slate-200/80 bg-white p-5 xl:col-span-3">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <h3 className="text-sm font-bold text-slate-900">Win rate by hour</h3>
                  <p className="mt-1 text-xs text-slate-500">Impressions ÷ bid responses with bids</p>
                </div>
                <div className="flex flex-wrap items-center gap-4 text-xs text-slate-500">
                  <span className="flex items-center gap-1.5"><i className="h-2 w-2 rounded-full bg-amber-500" />Impressions</span>
                  <span className="flex items-center gap-1.5"><i className="h-2 w-2 rounded-full bg-violet-500" />Bid responses</span>
                  <span className="flex items-center gap-1.5"><i className="h-2 w-2 rounded-full bg-emerald-500" />Win rate</span>
                </div>
              </div>
              <div className="mt-5 h-[270px] w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <ComposedChart data={chartData} barCategoryGap="25%" margin={{ top: 8, right: 4, left: -22, bottom: 0 }}>
                    <CartesianGrid stroke="#eef2f6" vertical={false} />
                    <XAxis dataKey="time" tick={{ fontSize: 10, fill: '#94a3b8' }} tickLine={false} axisLine={false} />
                    <YAxis yAxisId="count" tick={{ fontSize: 10, fill: '#94a3b8' }} tickLine={false} axisLine={false} tickFormatter={(value) => formatNumber(Number(value))} />
                    <YAxis yAxisId="rate" orientation="right" tick={{ fontSize: 10, fill: '#94a3b8' }} tickLine={false} axisLine={false} tickFormatter={(value) => `${value}%`} />
                    <Tooltip contentStyle={tooltipStyle} formatter={formatHourlyTooltip} />
                    <Bar yAxisId="count" dataKey="impressions" name="Impressions" fill="#f59e0b" radius={[3, 3, 0, 0]} />
                    <Bar yAxisId="count" dataKey="bidResponses" name="Bid responses" fill="#8b5cf6" radius={[3, 3, 0, 0]} />
                    <Line yAxisId="rate" type="monotone" dataKey="winRate" name="Win rate" stroke="#10b981" strokeWidth={2.5} dot={false} />
                  </ComposedChart>
                </ResponsiveContainer>
              </div>
            </article> : null}

            {dashboard?.bidPricesEnabled ? <article className="rounded-xl border border-slate-200/80 bg-white p-5 xl:col-span-2">
              <div><h3 className="text-sm font-bold text-slate-900">Bid price by line item</h3><p className="mt-1 text-xs text-slate-500">Hourly average PriceUSD from bidding results</p></div>
              {bidPriceChartData.length ? <div className="mt-5 h-[270px] w-full"><ResponsiveContainer width="100%" height="100%"><LineChart data={bidPriceChartData} margin={{ top: 8, right: 8, left: -16, bottom: 0 }}><CartesianGrid stroke="#eef2f6" vertical={false} /><XAxis dataKey="time" tick={{ fontSize: 10, fill: '#94a3b8' }} tickLine={false} axisLine={false} /><YAxis tick={{ fontSize: 10, fill: '#94a3b8' }} tickLine={false} axisLine={false} tickFormatter={(value) => `$${Number(value).toFixed(2)}`} /><Tooltip contentStyle={tooltipStyle} formatter={(value, name) => [`$${Number(value).toFixed(2)}`, `Line item ${String(name)}`]} />{bidPriceLineItems.map((lineItemId, index) => <Line key={lineItemId} type="monotone" dataKey={lineItemId} name={lineItemId} stroke={['#2563eb', '#14b8a6', '#f59e0b', '#8b5cf6', '#ef4444'][index % 5]} strokeWidth={2} dot={false} connectNulls />)}</LineChart></ResponsiveContainer></div> : <div className="flex h-[270px] items-center justify-center text-xs text-slate-500">{dashboard?.selectedLineItemId ? 'No bid prices for this line item and date range.' : 'Select a line item to view its bid prices.'}</div>}
            </article> : null}

            {dashboard?.bidPricesEnabled ? <article className="rounded-xl border border-slate-200/80 bg-white p-5 xl:col-span-3">
              <div><h3 className="text-sm font-bold text-slate-900">Bid offered by hour</h3><p className="mt-1 text-xs text-slate-500">Bidding Percentage</p></div>
              {bidReasonChartData.length ? <div className="mt-5 h-[270px] w-full"><ResponsiveContainer width="100%" height="100%"><BarChart data={bidReasonChartData} barGap={3} margin={{ top: 8, right: 8, left: -16, bottom: 0 }}><CartesianGrid stroke="#eef2f6" vertical={false} /><XAxis dataKey="time" tick={{ fontSize: 10, fill: '#94a3b8' }} tickLine={false} axisLine={false} /><YAxis domain={[0, 100]} tick={{ fontSize: 10, fill: '#94a3b8' }} tickLine={false} axisLine={false} tickFormatter={(value) => `${value}%`} /><Tooltip contentStyle={tooltipStyle} formatter={(value, name) => [`${Number(value).toFixed(1)}%`, String(name)]} /><Bar stackId="reason" dataKey="bidPercentage" name="Bid offered" fill="#2563eb" /><Bar stackId="reason" dataKey="noBidPercentage" name="No bid offered" fill="#f59e0b" radius={[3, 3, 0, 0]} /></BarChart></ResponsiveContainer></div> : <div className="flex h-[270px] items-center justify-center text-xs text-slate-500">No bid reason counts for this date range.</div>}
            </article> : null}

            {dashboard?.bidMetricsEnabled && dashboard.selectedLineItemId ? <ReasonCountChart data={dashboard.reasonCounts ?? []} /> : null}

          </section>

          <section className="grid grid-cols-1 gap-6 xl:grid-cols-5">
            <article className="rounded-xl border border-slate-200/80 bg-white p-5 xl:col-span-3"><div className="flex items-start justify-between"><div><h3 className="text-sm font-bold text-slate-900">Impressions · {selectedDateLabel} vs {previousDateLabel}</h3></div></div>{liveImpressionCompare.length ? <div className="mt-5 h-[245px]"><ResponsiveContainer width="100%" height="100%"><BarChart data={liveImpressionCompare} barGap={2} margin={{ top: 8, right: 4, left: -18, bottom: 0 }}><CartesianGrid stroke="#eef2f6" vertical={false} /><XAxis dataKey="time" tick={{ fontSize: 10, fill: '#94a3b8' }} tickLine={false} axisLine={false} /><YAxis tick={{ fontSize: 10, fill: '#94a3b8' }} tickLine={false} axisLine={false} tickFormatter={(value) => `${value / 1000}k`} /><Tooltip contentStyle={tooltipStyle} formatter={(value) => `${formatNumber(Number(value))}`} /><Bar dataKey="today" name={selectedDateLabel} fill="#2563eb" radius={[3, 3, 0, 0]} /><Bar dataKey="yesterday" name={previousDateLabel} fill="#cbd5e1" radius={[3, 3, 0, 0]} /></BarChart></ResponsiveContainer></div> : <div className="flex h-[245px] items-center justify-center text-xs text-slate-500">No comparison data available.</div>}</article>
            <article className="rounded-xl border border-slate-200/80 bg-white p-5 xl:col-span-2"><div><h3 className="text-sm font-bold text-slate-900">Delivery funnel</h3><p className="mt-1 text-xs text-slate-500">Selected date stream health</p></div>{liveFunnelData.length ? <><div className="relative mt-3 h-[205px]"><ResponsiveContainer width="100%" height="100%"><PieChart><Pie data={liveFunnelData} dataKey="value" nameKey="name" innerRadius={58} outerRadius={82} paddingAngle={3} stroke="none">{liveFunnelData.map((entry) => <Cell key={entry.name} fill={entry.color} />)}</Pie><Tooltip contentStyle={tooltipStyle} formatter={(value) => formatNumber(Number(value))} /></PieChart></ResponsiveContainer><div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center"><span className="text-2xl font-black text-slate-900">{formatNumber(liveFunnelData.find((item) => item.name === 'Impressions')?.value ?? 0)}</span><span className="text-[10px] uppercase tracking-wider text-slate-400">impressions</span></div></div><div className="space-y-2">{liveFunnelData.map((item) => <div key={item.name} className="flex items-center justify-between text-xs"><span className="flex items-center gap-2 text-slate-600"><i className="h-2 w-2 rounded-full" style={{ backgroundColor: item.color }} />{item.name}</span><span className="font-bold text-slate-800">{formatNumber(item.value)}</span></div>)}</div></> : <div className="flex h-[245px] items-center justify-center text-xs text-slate-500">No delivery data available.</div>}</article>
          </section>

          <section className="overflow-hidden rounded-xl border border-slate-200/80 bg-white">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 px-5 py-4">
              <div><h3 className="text-sm font-bold text-slate-900">Creatives by IPM</h3><p className="mt-1 text-xs text-slate-500">Creative-level delivery efficiency · installs per 1,000 impressions</p></div>
              <button type="button" onClick={downloadCreatives} disabled={!liveCreativeData.length} className="flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-600 transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50"><span className="material-symbols-outlined text-sm">download</span>Download CSV</button>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[620px] text-left text-xs"><thead className="bg-slate-50 text-[10px] uppercase tracking-wider text-slate-500"><tr><th className="px-5 py-3">Creative</th><th className="px-5 py-3">IPM</th><th className="px-5 py-3">Impressions</th><th className="px-5 py-3">Installs</th></tr></thead><tbody className="divide-y divide-slate-100">{liveCreativeData.length ? pagedCreativeData.map((item) => <tr key={item.creative}><td className="px-5 py-4 font-semibold text-slate-800">{item.creative}</td><td className="px-5 py-4 font-black text-slate-900">{item.ipm.toFixed(2)}</td><td className="px-5 py-4 text-slate-600">{formatNumber(item.impressions)}</td><td className="px-5 py-4 text-slate-600">{formatNumber(item.installs)}</td></tr>) : <tr><td className="px-5 py-6 text-slate-500" colSpan={4}>No creative-level URL data available for this range.</td></tr>}</tbody></table>
            </div>
            <TablePagination summary={liveCreativeData.length ? `Showing ${(creativePage - 1) * creativePageSize + 1}-${Math.min(creativePage * creativePageSize, liveCreativeData.length)} of ${liveCreativeData.length} creatives` : 'No creatives'} page={liveCreativeData.length && creativeTotalPages > 1 ? creativePage : undefined} totalPages={liveCreativeData.length && creativeTotalPages > 1 ? creativeTotalPages : undefined} onPageChange={setCreativePage} />
          </section>

          </>}

        </div>
      </main>
    </div>
  );
}
