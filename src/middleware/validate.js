const { BadRequestError } = require('../utils/errors');

/**
 * Validate request body / query / headers with a Joi schema.
 * @param {import('joi').ObjectSchema} schema
 * @param {'body'|'query'|'headers'} source
 */
function validate(schema, source = 'body') {
  return (req, _res, next) => {
    const { error, value } = schema.validate(req[source], {
      abortEarly: false,
      stripUnknown: true,
      convert: true,
    });

    if (error) {
      const details = error.details.map((d) => ({
        field: d.path.join('.'),
        message: d.message,
      }));
      return next(new BadRequestError('Validation failed', details));
    }

    req[source] = value;
    return next();
  };
}

module.exports = { validate };
