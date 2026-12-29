export const validate = (schemas) => (req, res, next) => {
  try {
    req.valid = {};
    if (schemas.body) req.valid.body = schemas.body.parse(req.body);
    if (schemas.query) req.valid.query = schemas.query.parse(req.query);
    if (schemas.params) req.valid.params = schemas.params.parse(req.params);
    next();
  } catch (err) {
    next(err); // ZodError is converted to a 400 by the error handler
  }
};