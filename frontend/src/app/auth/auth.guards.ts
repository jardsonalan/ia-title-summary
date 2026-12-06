import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { AuthService, Papel } from './auth.service';

export const autenticadoGuard: CanActivateFn = () => {
  const auth = inject(AuthService);
  return auth.autenticado() ? true : inject(Router).createUrlTree(['/login']);
};

export const visitanteGuard: CanActivateFn = () => {
  const auth = inject(AuthService);
  return auth.autenticado() ? inject(Router).createUrlTree([auth.rotaInicial(auth.papel())]) : true;
};

export const papelGuard =
  (papel: Papel): CanActivateFn =>
  () => {
    const auth = inject(AuthService);
    return auth.papel() === papel
      ? true
      : inject(Router).createUrlTree([auth.rotaInicial(auth.papel())]);
  };

export const inicioGuard: CanActivateFn = () => {
  const auth = inject(AuthService);
  return inject(Router).createUrlTree([auth.rotaInicial(auth.papel())]);
};
