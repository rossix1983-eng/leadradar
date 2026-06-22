import {
  CallHandler,
  ExecutionContext,
  Injectable,
  Logger,
  NestInterceptor,
} from "@nestjs/common";
import { Observable } from "rxjs";
import { tap } from "rxjs/operators";

interface LoggedRequest {
  method?: string;
  originalUrl?: string;
  url?: string;
  user?: { sub?: string };
}

interface LoggedResponse {
  statusCode?: number;
}

@Injectable()
export class LoggingInterceptor implements NestInterceptor {
  private readonly logger = new Logger("HTTP");

  intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
    const http = context.switchToHttp();
    const req = http.getRequest<LoggedRequest>();
    const started = Date.now();
    const method = req.method ?? "?";
    const url = req.originalUrl ?? req.url ?? "?";

    return next.handle().pipe(
      tap(() => {
        const res = http.getResponse<LoggedResponse>();
        this.logger.log(
          JSON.stringify({
            method,
            url,
            status: res.statusCode ?? 0,
            ms: Date.now() - started,
            user: req.user?.sub ?? null,
          }),
        );
      }),
    );
  }
}
