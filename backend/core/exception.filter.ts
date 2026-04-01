import { ExceptionFilter, Catch, ArgumentsHost, HttpException, HttpStatus } from '@nestjs/common';

@Catch()
export class AllExceptionsFilter implements ExceptionFilter {
    catch(exception: unknown, host: ArgumentsHost) {
        const ctx = host.switchToHttp();
        const response = ctx.getResponse();
        const request = ctx.getRequest();

        let status = HttpStatus.INTERNAL_SERVER_ERROR;
        let message = 'Internal server error';
        let error = null;

        if (exception instanceof HttpException) {
            status = exception.getStatus();
            const res = exception.getResponse();
            if (typeof res === 'string') {
                message = res;
            } else if (typeof res === 'object' && res !== null) {
                message = (res as any).message || message;
                error = (res as any).error || null;
            }
        } else {
            // Log lỗi không phải HttpException (VD: MongoDB errors)
            console.error('[ExceptionFilter] Unhandled error:', exception);
        }

        response.status(status).json({
            statusCode: status,
            message,
            error,
            data: null,
            timestamp: new Date().toISOString(),
            path: request.url,
        });
    }
}