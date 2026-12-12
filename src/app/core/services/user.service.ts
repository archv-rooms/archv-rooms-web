import { Injectable, inject } from '@angular/core';
import { HttpClient, HttpContext, HttpHeaders } from '@angular/common/http';
import { Observable, tap } from 'rxjs';
import { environment } from '../../../environments/environments';
import { AuthService } from './auth.service';
import { EMAIL_CHANGE_PASSWORD_CHECK } from '../interceptors/auth.interceptor';

export interface Plan {
  id: number;
  name: string;
  price: number;
  description: string;
  accessLevel: number;
}

export interface Subscription {
  id: number;
  userId: number;
  planId: number;
  status: string;
  createdAt: string;
  plan: Plan;
}

export interface UserProfile {
  id: number;
  name: string;
  username: string;
  email: string;
  pendingEmail?: string | null;
  avatar?: string;
  bio?: string | null;
  bioPublic?: boolean;
  isPrivate?: boolean;
  createdAt: string;
  subscriptions: Subscription[];
}

interface ProfileResponse {
  success: boolean;
  data: { user: UserProfile };
  message: string;
}

interface AvatarResponse {
  success: boolean;
  data: { avatar: string };
  message: string;
}

interface UpdateNameResponse {
  success: boolean;
  data: { name: string };
  message: string;
}

interface UpdateUsernameResponse {
  success: boolean;
  data: { username: string };
  message: string;
}

export interface EmailChangeRequestResponse {
  success: boolean;
  data: { pendingEmail: string };
  message: string;
}

export interface EmailChangeConfirmResponse {
  success: boolean;
  data: { email: string };
  message: string;
}

export interface AdminUserSettings {
  id: number;
  totalPlayedSeconds: number;
  activePlanId: number | null;
  status: 'active' | 'suspended';
  revision: string;
}

export type AdminUserSettingsChanges = Partial<Pick<AdminUserSettings, 'totalPlayedSeconds' | 'activePlanId' | 'status'>>;

@Injectable({ providedIn: 'root' })
export class UserService {
  private http = inject(HttpClient);
  private auth = inject(AuthService);
  private apiUrl = environment.apiUrl;

  private getAuthHeaders(): HttpHeaders {
    const token = localStorage.getItem('@archv:token');
    return new HttpHeaders({ 'Authorization': `Bearer ${token}` });
  }

  private getJsonHeaders(): HttpHeaders {
    const token = localStorage.getItem('@archv:token');
    return new HttpHeaders({
      'Authorization': `Bearer ${token}`,
      'Content-Type': 'application/json'
    });
  }

  // GET /user/profile
  getProfile(): Observable<ProfileResponse> {
    return this.http.get<ProfileResponse>(
      `${this.apiUrl}/user/profile`,
      { headers: this.getAuthHeaders() }
    );
  }

  // PATCH /user/name
  updateName(name: string): Observable<UpdateNameResponse> {
    const sessionToken = this.auth.getToken();
    return this.http.patch<UpdateNameResponse>(
      `${this.apiUrl}/user/name`,
      { name },
      { headers: this.getJsonHeaders() }
    ).pipe(tap(response => {
      if (response.success) this.auth.updateCachedDisplayName(response.data.name, sessionToken);
    }));
  }

  updateUsername(username: string): Observable<UpdateUsernameResponse> {
    const sessionToken = this.auth.getToken();
    return this.http.patch<UpdateUsernameResponse>(
      `${this.apiUrl}/user/username`,
      { username },
      { headers: this.getJsonHeaders() }
    ).pipe(tap(response => {
      if (response.success) this.auth.updateCachedUsername(response.data.username, sessionToken);
    }));
  }

  // POST /user/email/request
  requestEmailChange(newEmail: string, password: string): Observable<EmailChangeRequestResponse> {
    return this.http.post<EmailChangeRequestResponse>(
      `${this.apiUrl}/user/email/request`,
      { newEmail, password },
      { headers: this.getJsonHeaders(), context: new HttpContext().set(EMAIL_CHANGE_PASSWORD_CHECK, true) }
    );
  }

  // DELETE /user/email/request
  cancelEmailChange(): Observable<{ success: boolean; message: string }> {
    return this.http.delete<{ success: boolean; message: string }>(
      `${this.apiUrl}/user/email/request`,
      { headers: this.getAuthHeaders() }
    );
  }

  // POST /user/email/confirm (pública: não precisa de login)
  confirmEmailChange(token: string): Observable<EmailChangeConfirmResponse> {
    return this.http.post<EmailChangeConfirmResponse>(
      `${this.apiUrl}/user/email/confirm`,
      { token }
    );
  }

  updateBio(bio: string | null, bioPublic: boolean) {
    return this.http.patch<{ success: boolean; data: { bio: string | null; bioPublic: boolean } }>(
      `${this.apiUrl}/user/bio`, { bio, bioPublic }, { headers: this.getJsonHeaders() }
    );
  }

  updatePrivacy(isPrivate: boolean) {
    return this.http.patch<{ success: boolean; data: { isPrivate: boolean } }>(
      `${this.apiUrl}/user/privacy`, { isPrivate }, { headers: this.getJsonHeaders() }
    );
  }

  // PATCH /user/avatar-file
  updateAvatarFile(file: File): Observable<AvatarResponse> {
    const formData = new FormData();
    formData.append('avatar', file);
    return this.http.patch<AvatarResponse>(
      `${this.apiUrl}/user/avatar-file`,
      formData,
      { headers: this.getAuthHeaders() }
    );
  }

  // GET /admin/users
  getAllUsers(): Observable<any> {
    return this.http.get<any>(
      `${this.apiUrl}/admin/users`,
      { headers: this.getAuthHeaders() }
    );
  }

  getAdminUserSettings(id: number) {
    return this.http.get<{ success: boolean; data: AdminUserSettings }>(
      `${this.apiUrl}/admin/users/${id}/management`, { headers: this.getAuthHeaders() },
    );
  }

  updateAdminUserSettings(id: number, data: AdminUserSettingsChanges & { reason: string; revision: string }) {
    return this.http.patch<{ success: boolean; data: { user: AdminUserSettings; auditId: string } }>(
      `${this.apiUrl}/admin/users/${id}/management`, data, { headers: this.getJsonHeaders() },
    );
  }

  // PATCH /admin/users/:id/role
  setUserRole(id: number, role: string): Observable<any> {
    return this.http.patch(
      `${this.apiUrl}/admin/users/${id}/role`,
      { role },
      { headers: this.getJsonHeaders() }
    );
  }

  // PATCH /admin/users/:id/status
  setUserStatus(id: number, status: string): Observable<any> {
    return this.http.patch(
      `${this.apiUrl}/admin/users/${id}/status`,
      { status },
      { headers: this.getJsonHeaders() }
    );
  }

  // GET /user/payments
  getPaymentHistory(): Observable<any> {
    return this.http.get<any>(
     `${this.apiUrl}/user/payments`,
     { headers: this.getAuthHeaders() }
    );
  }
}
