import sys
from typing import Optional

from webserver.http import Request

from apiserver.handlers.base_handler import BaseHandler
from apiserver.response import Response
from errors import EXCEPTION_ERROR, INTERNAL_ERROR


class API:
    def __init__(self) -> None:
        self.handler = {}

    def register_handler(self, handler: BaseHandler):
        assert isinstance(handler, BaseHandler)
        self.handler[handler.paths[0]] = handler

    def call_handler(self, request: Request) -> Optional[Response]:
        response = None
        try:
            for path in self.handler.keys():
                if request.path.startswith(path):
                    response = self.handler[path].router(request)
        except (AssertionError, KeyError, TypeError, ValueError) as e:
            return Response.from_dict(*EXCEPTION_ERROR(e))
        except Exception as e:
            sys.print_exception(e)
            return Response.from_dict(*INTERNAL_ERROR)
        return response

    def router(self, request: Request) -> Response:
        response = self.call_handler(request)
        if response is None:
            return Response(
                {
                    "error": "METHOD {} :: PATH {} unsupported!".format(
                        request.method, request.path
                    ),
                    "code": 501,
                },
                501,
            )
        return response

    def handle(self, request: Request) -> Response:
        if request is None:
            return Response(
                {"error": "HTTP 1.1 only supported.", "code": 505},
                505,
            )
        return self.router(request)
