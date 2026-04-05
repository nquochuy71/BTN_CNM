/**
 * Signup form validation errors
 */
export interface SignUpFormErrors {
  phone?: string;
  email?: string;
  password?: string;
  confirmPassword?: string;
  firstName?: string;
  lastName?: string;
}

/**
 * Validate signup form data
 * Returns object with error messages for each field (empty if no errors)
 */
export function validateSignUpForm(data: {
  phone: string;
  email: string;
  password: string;
  confirmPassword: string;
  firstName: string;
  lastName: string;
}): SignUpFormErrors {
  const errors: SignUpFormErrors = {};

  const normalizedPhone = (data.phone || '').replace(/\s+/g, '');
  if (!normalizedPhone) {
    errors.phone = 'Vui lòng nhập số điện thoại';
  } else if (!/^\d{9,11}$/.test(normalizedPhone)) {
    errors.phone = 'Số điện thoại không hợp lệ';
  }

  const emailTrimmed = (data.email || '').trim();
  if (!emailTrimmed) {
    errors.email = 'Vui lòng nhập email';
  } else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(emailTrimmed)) {
    errors.email = 'Email không hợp lệ';
  }

  // Validate password
  if (!data.password) {
    errors.password = 'Vui lòng nhập mật khẩu';
  } else if (data.password.length < 6) {
    errors.password = 'Mật khẩu phải có ít nhất 6 ký tự';
  }

  // Validate confirmPassword
  if (!data.confirmPassword) {
    errors.confirmPassword = 'Vui lòng xác nhận mật khẩu';
  } else if (data.password !== data.confirmPassword) {
    errors.confirmPassword = 'Mật khẩu xác nhận không khớp';
  }

  // Validate firstName
  const firstNameTrimmed = data.firstName?.trim() || '';
  if (!firstNameTrimmed) {
    errors.firstName = 'Vui lòng nhập tên';
  } else if (firstNameTrimmed.length > 50) {
    errors.firstName = 'Tên tối đa 50 ký tự';
  }

  // Validate lastName
  const lastNameTrimmed = data.lastName?.trim() || '';
  if (!lastNameTrimmed) {
    errors.lastName = 'Vui lòng nhập họ';
  } else if (lastNameTrimmed.length > 50) {
    errors.lastName = 'Họ tối đa 50 ký tự';
  }

  return errors;
}

/**
 * Check if signup form has any validation errors
 */
export function isSignUpFormValid(errors: SignUpFormErrors): boolean {
  return Object.keys(errors).length === 0;
}

/**
 * Validate login form data
 */
export interface LoginFormErrors {
  phone?: string;
  password?: string;
}

export function validateLoginForm(data: {
  phone: string;
  password: string;
}): LoginFormErrors {
  const errors: LoginFormErrors = {};

  if (!data.phone?.trim()) {
    errors.phone = 'Vui lòng nhập số điện thoại';
  }

  if (!data.password?.trim()) {
    errors.password = 'Vui lòng nhập mật khẩu';
  }

  return errors;
}

export function isLoginFormValid(errors: LoginFormErrors): boolean {
  return Object.keys(errors).length === 0;
}
