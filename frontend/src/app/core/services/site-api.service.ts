import { Injectable } from '@angular/core';
import { HttpClient, HttpEvent, HttpHeaders, HttpParams, HttpResponse } from '@angular/common/http';
import { Observable, map } from 'rxjs';
import {
  AnalyzeRequestPayload,
  AnalyzeResponse,
  HealthResponse,
  SiteDetail,
  SiteFilterState,
  SiteListResponse,
  StatisticsResponse,
  UploadResponse,
  WeightsResponse,
} from '../models/site.model';
import { buildExportParams } from '../utils/filter.utils';

@Injectable({ providedIn: 'root' })
export class SiteApiService {
  private readonly baseUrl = '/api';

  constructor(private readonly http: HttpClient) {}

  getHealth(): Observable<HealthResponse> {
    return this.http.get<HealthResponse>(`${this.baseUrl}/health`);
  }

  getSites(
    filters: Partial<SiteFilterState> = {},
    limit = 500,
    offset = 0
  ): Observable<SiteListResponse> {
    let params = new HttpParams()
      .set('limit', String(limit))
      .set('offset', String(offset));

    const queryMap = buildExportParams(filters);
    for (const [key, value] of Object.entries(queryMap)) {
      params = params.set(key, value);
    }

    return this.http.get<SiteListResponse>(`${this.baseUrl}/sites`, { params });
  }

  getSiteDetail(siteId: number): Observable<SiteDetail> {
    return this.http.get<SiteDetail>(`${this.baseUrl}/sites/${siteId}`);
  }

  getStatistics(): Observable<StatisticsResponse> {
    return this.http.get<StatisticsResponse>(`${this.baseUrl}/statistics`);
  }

  getWeights(): Observable<WeightsResponse> {
    return this.http.get<WeightsResponse>(`${this.baseUrl}/weights`);
  }

  analyze(payload: AnalyzeRequestPayload, apiKey?: string): Observable<AnalyzeResponse> {
    const headers = this.buildAuthHeaders(apiKey);
    return this.http.post<AnalyzeResponse>(`${this.baseUrl}/analyze`, payload, { headers });
  }

  uploadCsv(file: File, apiKey?: string): Observable<HttpEvent<UploadResponse>> {
    const formData = new FormData();
    formData.append('file', file);
    const headers = this.buildAuthHeaders(apiKey);
    return this.http.post<UploadResponse>(`${this.baseUrl}/sites/upload`, formData, {
      headers,
      reportProgress: true,
      observe: 'events',
    });
  }

  exportSites(
    format: 'csv' | 'json',
    filters: Partial<SiteFilterState> = {}
  ): Observable<{ blob: Blob; filename: string }> {
    let params = new HttpParams().set('format', format);
    const queryMap = buildExportParams(filters);
    for (const [key, value] of Object.entries(queryMap)) {
      params = params.set(key, value);
    }

    return this.http
      .get(`${this.baseUrl}/export`, {
        params,
        observe: 'response',
        responseType: 'blob',
      })
      .pipe(
        map((res: HttpResponse<Blob>) => {
          const disposition = res.headers.get('Content-Disposition') || '';
          const match = /filename="?([^"]+)"?/i.exec(disposition);
          const filename = match?.[1] ?? `solar-sites.${format}`;
          return {
            blob: res.body ?? new Blob(),
            filename,
          };
        })
      );
  }

  private buildAuthHeaders(apiKey?: string): HttpHeaders {
    const trimmed = apiKey?.trim();
    return trimmed ? new HttpHeaders({ 'X-API-Key': trimmed }) : new HttpHeaders();
  }
}
