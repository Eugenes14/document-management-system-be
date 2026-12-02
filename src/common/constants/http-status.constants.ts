import { StatusCodes, ReasonPhrases } from 'http-status-codes';

/**
 * Single import path for HTTP status names, so call sites read
 * `HttpStatus.CONFLICT` instead of a bare `409`. Re-exported rather than
 * imported ad hoc so the whole codebase commits to one source.
 */
export { StatusCodes as HttpStatus, ReasonPhrases };
