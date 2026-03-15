/**
 * User info được decode từ JWT payload hoặc trả về từ login
 */
export interface User {
    _id?: string;
    username: string;
    fullname: string;
    firstName?: string;
    lastName?: string;
    avatar?: string;
    email?: string;
    role: 'USER' | 'ADMIN';
    gender?: 'MALE' | 'FEMALE' | 'OTHER';
}

/**
 * Request body gửi lên khi login
 */
export interface LoginRequest {
    username: string;
    password: string;
}

/**
 * Request body gửi lên khi signup
 */
export interface SignUpRequest {
    username: string;
    password: string;
    firstName: string;
    lastName: string;
}

/**
 * Response trả về từ authService.login() (đã unwrap)
 */
export interface LoginResponse {
    access_token: string;
    refresh_token: string;
    user: User;
}

/**
 * Response trả về từ authService.signup()
 */
export interface SignupResponse {
    access_token: string;
    refresh_token: string;
    user: User;
}

/**
 * Response trả về từ authService.refreshToken()
 */
export interface RefreshResponse {
    access_token: string;
}
