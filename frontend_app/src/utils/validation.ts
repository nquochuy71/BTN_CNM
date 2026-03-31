/**
 * Signup form validation errors
 */
export interface SignUpFormErrors {
  username?: string;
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
  username: string;
  password: string;
  confirmPassword: string;
  firstName: string;
  lastName: string;
}): SignUpFormErrors {
  const errors: SignUpFormErrors = {};

  // Validate username
  if (!data.username) {
    errors.username = 'Vui lòng nhập tên đăng nhập';
  } else if (data.username.length < 3) {
    errors.username = 'Tên đăng nhập phải có ít nhất 3 ký tự';
  } else if (data.username.length > 20) {
    errors.username = 'Tên đăng nhập tối đa 20 ký tự';
  } else if (/\s/.test(data.username)) {
    errors.username = 'Tên đăng nhập không được chứa khoảng trắng';
  } else if (!/^[a-zA-Z0-9_]+$/.test(data.username)) {
    errors.username = 'Chỉ dùng chữ cái, số và dấu gạch dưới';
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
  username?: string;
  password?: string;
}

export function validateLoginForm(data: {
  username: string;
  password: string;
}): LoginFormErrors {
  const errors: LoginFormErrors = {};

  if (!data.username?.trim()) {
    errors.username = 'Vui lòng nhập tên đăng nhập';
  }

  if (!data.password?.trim()) {
    errors.password = 'Vui lòng nhập mật khẩu';
  }

  return errors;
}

export function isLoginFormValid(errors: LoginFormErrors): boolean {
  return Object.keys(errors).length === 0;
}
