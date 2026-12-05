import panjiaRequest from './index';

/**
 * 菜单二次密码（与工资/合同查询密码共用同一套员工凭据）。
 * 哪些菜单需要二次密码由 sys_menu.second_pwd 配置。
 */
export const secondPasswordApi = {
  /** 当前登录员工是否已设置二次密码 */
  status() {
    return panjiaRequest.get<{ hasPassword: boolean }>('/people/second-password/status');
  },
  /** 校验二次密码 */
  verify(password: string) {
    return panjiaRequest.post<void>('/people/second-password/verify', { password });
  },
  /** 首次设置/修改二次密码 */
  set(password: string, oldPassword?: string) {
    const body: Record<string, string> = { password };
    if (oldPassword) body.oldPassword = oldPassword;
    return panjiaRequest.put<void>('/people/second-password', body);
  }
};
