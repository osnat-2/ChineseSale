import { readHttpErrorMessage } from './api-message';

describe('readHttpErrorMessage', () => {
  it('formats validation-problem field messages for a form alert', () => {
    const error = {
      error: {
        title: 'One or more validation errors occurred.',
        errors: {
          Name: ['The Name field is required.'],
          Phone: ['The field Phone must be a string with a minimum length of 9.'],
        },
      },
    };

    expect(readHttpErrorMessage(error)).toBe(
      'One or more validation errors occurred. Name: The Name field is required. Phone: The field Phone must be a string with a minimum length of 9.'
    );
  });

  it('prefers the API message and safely ignores malformed validation errors', () => {
    expect(readHttpErrorMessage({ error: { message: 'Request rejected.' } })).toBe('Request rejected.');
    expect(readHttpErrorMessage({ error: { errors: 'invalid' } })).toBeNull();
  });
});
