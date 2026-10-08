import { registerDecorator, ValidationOptions } from 'class-validator';

/**
 * 0.5 단위 숫자인지 검사. class-validator 의 IsDivisibleBy 는 validator.js 에 위임하며
 * 나눗수를 parseInt 하므로 0.5 같은 소수 단위를 검사할 수 없다.
 */
export function IsHalfStep(options?: ValidationOptions): PropertyDecorator {
  return (target: object, propertyKey: string | symbol): void => {
    registerDecorator({
      name: 'isHalfStep',
      target: target.constructor,
      propertyName: String(propertyKey),
      options: { message: '$property must be a multiple of 0.5', ...options },
      validator: {
        validate: (value: unknown): boolean =>
          typeof value === 'number' && Number.isFinite(value) && Number.isInteger(value * 2),
      },
    });
  };
}
