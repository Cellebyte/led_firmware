/* eslint-disable */
/* tslint:disable */
// @ts-nocheck
/*
 * ---------------------------------------------------------------
 * ## THIS FILE WAS GENERATED VIA SWAGGER-TYPESCRIPT-API        ##
 * ##                                                           ##
 * ## AUTHOR: acacode                                           ##
 * ## SOURCE: https://github.com/acacode/swagger-typescript-api ##
 * ---------------------------------------------------------------
 */

export enum AnimationDirection {
  Up = "up",
  Down = "down",
}

export enum ParticleEffect {
  Fireworks = "fireworks",
  Dripdrop = "dripdrop",
  Sparkler = "sparkler",
  Pinball = "pinball",
}

export enum Animation {
  Snake = "snake",
  Normal = "normal",
  Breath = "breath",
  Rainbow = "rainbow",
  Hourglass = "hourglass",
  Particles = "particles",
  Off = "off",
  Manual = "manual",
}

export type PolyAnimation =
  | ({
      animation: "normal";
    } & NormalAnimation)
  | ({
      animation: "snake";
    } & SnakeAnimation)
  | ({
      animation: "breath";
    } & BreathAnimation)
  | ({
      animation: "rainbow";
    } & RainbowAnimation)
  | ({
      animation: "hourglass";
    } & HourglassAnimation)
  | ({
      animation: "particles";
    } & ParticleAnimation);

export interface RGB {
  /**
   * @format int32
   * @min 0
   * @max 255
   */
  red: number;
  /**
   * @format int32
   * @min 0
   * @max 255
   */
  green: number;
  /**
   * @format int32
   * @min 0
   * @max 255
   */
  blue: number;
}

export interface ColourPalettes {
  colour_palettes: number[];
  /** @format int32 */
  amount: number;
  /** @format int32 */
  slots: number;
}

/** @example {"1":{"red":255,"green":255,"blue":255},"2":{"red":0,"green":0,"blue":0}} */
export type ColourPalette = Record<string, RGB>;

export interface AnimationObject {
  animation: Animation;
}

export type SnakeAnimation = NormalAnimation & {
  /**
   * Has to be smaller than the number of LEDs
   * @format int32
   * @min 1
   */
  length?: number;
  /**
   * Has to be smaller than the number of LEDs
   * @format int32
   * @min 1
   */
  steps?: number;
  direction?: AnimationDirection;
  /** Shows all colours at once, change_colour is ignored then */
  all_colours?: boolean;
};

export interface RainbowAnimation {
  /**
   * @format int32
   * @min 1
   */
  period?: number;
}

export interface EffectAnimation {
  animation?: Animation;
  /** @minItems 1 */
  colour_selectors?: number[];
  /** @format int32 */
  palette_selector?: number;
  direction?: AnimationDirection;
}

/** Starts over when the animation is selected or its duration changes */
export type HourglassAnimation = EffectAnimation & {
  /**
   * Seconds until the sand has run through
   * @format int32
   * @min 1
   * @max 86400
   */
  duration?: number;
  /**
   * Seconds left
   * @format int32
   * @min 0
   */
  remaining?: number;
};

/** The ground is at the first LED for the direction up and at the last one for down */
export type ParticleAnimation = EffectAnimation & {
  effect?: ParticleEffect;
  /**
   * @format int32
   * @min 1
   * @max 100
   */
  speed?: number;
  /**
   * Amount of particles
   * @format int32
   * @min 1
   * @max 100
   */
  density?: number;
};

export type BreathAnimation = NormalAnimation & {
  /**
   * @format float
   * @min 0.001
   * @max 1
   */
  dim_percentage?: number;
};

export interface NormalAnimation {
  animation?: Animation;
  /** @minItems 1 */
  colour_selectors?: number[];
  /** @format int32 */
  palette_selector?: number;
  current_colour?: RGB;
  change_colour?: boolean;
}

export interface Error {
  /** @format int32 */
  code: number;
  error: string;
}

export interface LenObject {
  /** @format int32 */
  first: number;
  /** @format int32 */
  last: number;
}

export type QueryParamsType = Record<string | number, any>;
export type ResponseFormat = keyof Omit<Body, "body" | "bodyUsed">;

export interface FullRequestParams extends Omit<RequestInit, "body"> {
  /** set parameter to `true` for call `securityWorker` for this request */
  secure?: boolean;
  /** request path */
  path: string;
  /** content type of request body */
  type?: ContentType;
  /** query params */
  query?: QueryParamsType;
  /** format of response (i.e. response.json() -> format: "json") */
  format?: ResponseFormat;
  /** request body */
  body?: unknown;
  /** base url */
  baseUrl?: string;
  /** request cancellation token */
  cancelToken?: CancelToken;
}

export type RequestParams = Omit<
  FullRequestParams,
  "body" | "method" | "query" | "path"
>;

export interface ApiConfig<SecurityDataType = unknown> {
  baseUrl?: string;
  baseApiParams?: Omit<RequestParams, "baseUrl" | "cancelToken" | "signal">;
  securityWorker?: (
    securityData: SecurityDataType | null,
  ) => Promise<RequestParams | void> | RequestParams | void;
  customFetch?: typeof fetch;
}

export interface HttpResponse<D extends unknown, E extends unknown = unknown>
  extends Response {
  data: D;
  error: E;
}

type CancelToken = Symbol | string | number;

export enum ContentType {
  Json = "application/json",
  JsonApi = "application/vnd.api+json",
  FormData = "multipart/form-data",
  UrlEncoded = "application/x-www-form-urlencoded",
  Text = "text/plain",
}

export class HttpClient<SecurityDataType = unknown> {
  public baseUrl: string = "http://leds.example.com";
  private securityData: SecurityDataType | null = null;
  private securityWorker?: ApiConfig<SecurityDataType>["securityWorker"];
  private abortControllers = new Map<CancelToken, AbortController>();
  private customFetch = (...fetchParams: Parameters<typeof fetch>) =>
    fetch(...fetchParams);

  private baseApiParams: RequestParams = {
    credentials: "same-origin",
    headers: {},
    redirect: "follow",
    referrerPolicy: "no-referrer",
  };

  constructor(apiConfig: ApiConfig<SecurityDataType> = {}) {
    Object.assign(this, apiConfig);
  }

  public setSecurityData = (data: SecurityDataType | null) => {
    this.securityData = data;
  };

  protected encodeQueryParam(key: string, value: any) {
    const encodedKey = encodeURIComponent(key);
    return `${encodedKey}=${encodeURIComponent(typeof value === "number" ? value : `${value}`)}`;
  }

  protected addQueryParam(query: QueryParamsType, key: string) {
    return this.encodeQueryParam(key, query[key]);
  }

  protected addArrayQueryParam(query: QueryParamsType, key: string) {
    const value = query[key];
    return value.map((v: any) => this.encodeQueryParam(key, v)).join("&");
  }

  protected toQueryString(rawQuery?: QueryParamsType): string {
    const query = rawQuery || {};
    const keys = Object.keys(query).filter(
      (key) => "undefined" !== typeof query[key],
    );
    return keys
      .map((key) =>
        Array.isArray(query[key])
          ? this.addArrayQueryParam(query, key)
          : this.addQueryParam(query, key),
      )
      .join("&");
  }

  protected addQueryParams(rawQuery?: QueryParamsType): string {
    const queryString = this.toQueryString(rawQuery);
    return queryString ? `?${queryString}` : "";
  }

  private contentFormatters: Record<ContentType, (input: any) => any> = {
    [ContentType.Json]: (input: any) =>
      input !== null && (typeof input === "object" || typeof input === "string")
        ? JSON.stringify(input)
        : input,
    [ContentType.JsonApi]: (input: any) =>
      input !== null && (typeof input === "object" || typeof input === "string")
        ? JSON.stringify(input)
        : input,
    [ContentType.Text]: (input: any) =>
      input !== null && typeof input !== "string"
        ? JSON.stringify(input)
        : input,
    [ContentType.FormData]: (input: any) => {
      if (input instanceof FormData) {
        return input;
      }

      return Object.keys(input || {}).reduce((formData, key) => {
        const property = input[key];
        formData.append(
          key,
          property instanceof Blob
            ? property
            : typeof property === "object" && property !== null
              ? JSON.stringify(property)
              : `${property}`,
        );
        return formData;
      }, new FormData());
    },
    [ContentType.UrlEncoded]: (input: any) => this.toQueryString(input),
  };

  protected mergeRequestParams(
    params1: RequestParams,
    params2?: RequestParams,
  ): RequestParams {
    return {
      ...this.baseApiParams,
      ...params1,
      ...(params2 || {}),
      headers: {
        ...(this.baseApiParams.headers || {}),
        ...(params1.headers || {}),
        ...((params2 && params2.headers) || {}),
      },
    };
  }

  protected createAbortSignal = (
    cancelToken: CancelToken,
  ): AbortSignal | undefined => {
    if (this.abortControllers.has(cancelToken)) {
      const abortController = this.abortControllers.get(cancelToken);
      if (abortController) {
        return abortController.signal;
      }
      return void 0;
    }

    const abortController = new AbortController();
    this.abortControllers.set(cancelToken, abortController);
    return abortController.signal;
  };

  public abortRequest = (cancelToken: CancelToken) => {
    const abortController = this.abortControllers.get(cancelToken);

    if (abortController) {
      abortController.abort();
      this.abortControllers.delete(cancelToken);
    }
  };

  public request = async <T = any, E = any>({
    body,
    secure,
    path,
    type,
    query,
    format,
    baseUrl,
    cancelToken,
    ...params
  }: FullRequestParams): Promise<HttpResponse<T, E>> => {
    const secureParams =
      ((typeof secure === "boolean" ? secure : this.baseApiParams.secure) &&
        this.securityWorker &&
        (await this.securityWorker(this.securityData))) ||
      {};
    const requestParams = this.mergeRequestParams(params, secureParams);
    const queryString = query && this.toQueryString(query);
    const payloadFormatter = this.contentFormatters[type || ContentType.Json];
    const responseFormat = format || requestParams.format;

    return this.customFetch(
      `${baseUrl || this.baseUrl || ""}${path}${queryString ? `?${queryString}` : ""}`,
      {
        ...requestParams,
        headers: {
          ...(requestParams.headers || {}),
          ...(type && type !== ContentType.FormData
            ? { "Content-Type": type }
            : {}),
        },
        signal:
          (cancelToken
            ? this.createAbortSignal(cancelToken)
            : requestParams.signal) || null,
        body:
          typeof body === "undefined" || body === null
            ? null
            : payloadFormatter(body),
      },
    ).then(async (response) => {
      const r = response as HttpResponse<T, E>;
      r.data = null as unknown as T;
      r.error = null as unknown as E;

      const responseToParse = responseFormat ? response.clone() : response;
      const data = !responseFormat
        ? r
        : await responseToParse[responseFormat]()
            .then((data) => {
              if (r.ok) {
                r.data = data;
              } else {
                r.error = data;
              }
              return r;
            })
            .catch((e) => {
              r.error = e;
              return r;
            });

      if (cancelToken) {
        this.abortControllers.delete(cancelToken);
      }

      if (!response.ok) throw data;
      return data;
    });
  };
}

/**
 * @title LED Firmware API
 * @version 1.0.0
 * @license MIT
 * @baseUrl http://leds.example.com
 */
export class Api<
  SecurityDataType extends unknown,
> extends HttpClient<SecurityDataType> {
  palettes = {
    /**
     * No description
     *
     * @tags colour_palettes
     * @name GetPalettes
     * @summary List all colour palettes available on the MicroController
     * @request GET:/palettes/
     */
    getPalettes: (params: RequestParams = {}) =>
      this.request<ColourPalettes, Error>({
        path: `/palettes/`,
        method: "GET",
        format: "json",
        ...params,
      }),

    /**
     * No description
     *
     * @tags colour_palettes
     * @name GetPalette
     * @summary Get all colours from a colour_palette from the MicroController
     * @request GET:/palettes/{pallette_id}/
     */
    getPalette: (palletteId: number, params: RequestParams = {}) =>
      this.request<ColourPalette, Error>({
        path: `/palettes/${palletteId}/`,
        method: "GET",
        format: "json",
        ...params,
      }),

    /**
     * No description
     *
     * @tags colours
     * @name PostColours
     * @summary Insert a new colour into the colour_palette
     * @request POST:/palettes/{pallette_id}/colours/
     */
    postColours: (palletteId: number, data: RGB, params: RequestParams = {}) =>
      this.request<ColourPalette, Error>({
        path: `/palettes/${palletteId}/colours/`,
        method: "POST",
        body: data,
        type: ContentType.Json,
        format: "json",
        ...params,
      }),

    /**
     * No description
     *
     * @tags colours
     * @name DeleteColours
     * @summary Delete all colours from a colour_palette from the MicroController
     * @request DELETE:/palettes/{pallette_id}/colours/
     */
    deleteColours: (palletteId: number, params: RequestParams = {}) =>
      this.request<ColourPalette, Error>({
        path: `/palettes/${palletteId}/colours/`,
        method: "DELETE",
        format: "json",
        ...params,
      }),

    /**
     * No description
     *
     * @tags colours
     * @name GetColours
     * @summary Get all colours from a colour_palette from the MicroController
     * @request GET:/palettes/{pallette_id}/colours/
     */
    getColours: (palletteId: number, params: RequestParams = {}) =>
      this.request<ColourPalette, Error>({
        path: `/palettes/${palletteId}/colours/`,
        method: "GET",
        format: "json",
        ...params,
      }),

    /**
     * No description
     *
     * @tags colours
     * @name PostColour
     * @summary Store a colour into the colour_palette from the MicroController at this slot
     * @request POST:/palettes/{pallette_id}/colours/{colour_id}/
     */
    postColour: (
      palletteId: number,
      colourId: number,
      data: RGB,
      params: RequestParams = {},
    ) =>
      this.request<RGB, Error>({
        path: `/palettes/${palletteId}/colours/${colourId}/`,
        method: "POST",
        body: data,
        type: ContentType.Json,
        format: "json",
        ...params,
      }),

    /**
     * No description
     *
     * @tags colours
     * @name DeleteColour
     * @summary Delete a colour in the colour_palette from the MicroController at this slot
     * @request DELETE:/palettes/{pallette_id}/colours/{colour_id}/
     */
    deleteColour: (
      palletteId: number,
      colourId: number,
      params: RequestParams = {},
    ) =>
      this.request<RGB, Error>({
        path: `/palettes/${palletteId}/colours/${colourId}/`,
        method: "DELETE",
        format: "json",
        ...params,
      }),

    /**
     * No description
     *
     * @tags colours
     * @name GetColour
     * @summary Get a specific colour from a colour_palette from the MicroController
     * @request GET:/palettes/{pallette_id}/colours/{colour_id}/
     */
    getColour: (
      palletteId: number,
      colourId: number,
      params: RequestParams = {},
    ) =>
      this.request<RGB, Error>({
        path: `/palettes/${palletteId}/colours/${colourId}/`,
        method: "GET",
        format: "json",
        ...params,
      }),
  };
  leds = {
    /**
     * No description
     *
     * @tags leds
     * @name PostLeds
     * @summary Set all Leds with the object provided also sets animation to manual.
     * @request POST:/leds/
     */
    postLeds: (data: RGB, params: RequestParams = {}) =>
      this.request<RGB, Error>({
        path: `/leds/`,
        method: "POST",
        body: data,
        type: ContentType.Json,
        format: "json",
        ...params,
      }),

    /**
     * No description
     *
     * @tags leds
     * @name GetLeds
     * @summary Get Leds RGB information from led of the strip.
     * @request GET:/leds/{led_id}/
     */
    getLeds: (ledId: number, params: RequestParams = {}) =>
      this.request<RGB, Error>({
        path: `/leds/${ledId}/`,
        method: "GET",
        format: "json",
        ...params,
      }),

    /**
     * No description
     *
     * @tags leds
     * @name PostLed
     * @summary Set Leds of this id with the object provided also sets animation to manual.
     * @request POST:/leds/{led_id}/
     */
    postLed: (ledId: number, data: RGB, params: RequestParams = {}) =>
      this.request<RGB, Error>({
        path: `/leds/${ledId}/`,
        method: "POST",
        body: data,
        type: ContentType.Json,
        format: "json",
        ...params,
      }),
  };
  lens = {
    /**
     * No description
     *
     * @tags lenth
     * @name GetStrip
     * @summary Get the length of the led strip
     * @request GET:/lens/
     */
    getStrip: (params: RequestParams = {}) =>
      this.request<LenObject, Error>({
        path: `/lens/`,
        method: "GET",
        format: "json",
        ...params,
      }),
  };
  gc = {
    /**
     * No description
     *
     * @tags debug
     * @name Gc
     * @summary Trigger manual gc for debugging memory
     * @request GET:/gc/
     */
    gc: (params: RequestParams = {}) =>
      this.request<object, any>({
        path: `/gc/`,
        method: "GET",
        format: "json",
        ...params,
      }),
  };
  animation = {
    /**
     * No description
     *
     * @tags animation
     * @name GetAnimation
     * @summary Get the current active animation
     * @request GET:/animation/
     */
    getAnimation: (params: RequestParams = {}) =>
      this.request<AnimationObject, Error>({
        path: `/animation/`,
        method: "GET",
        format: "json",
        ...params,
      }),

    /**
     * No description
     *
     * @tags animation
     * @name PutAnimation
     * @summary Update to the provied animation.
     * @request PUT:/animation/
     */
    putAnimation: (data: AnimationObject, params: RequestParams = {}) =>
      this.request<AnimationObject, Error>({
        path: `/animation/`,
        method: "PUT",
        body: data,
        type: ContentType.Json,
        format: "json",
        ...params,
      }),

    /**
     * No description
     *
     * @tags animation
     * @name AnimationDetail
     * @summary Get current configuration for the provided animation
     * @request GET:/animation/{animation}
     */
    animationDetail: (animation: Animation, params: RequestParams = {}) =>
      this.request<PolyAnimation, Error>({
        path: `/animation/${animation}`,
        method: "GET",
        format: "json",
        ...params,
      }),

    /**
     * No description
     *
     * @tags animation
     * @name AnimationUpdate
     * @summary Update the configuration for the provided animation
     * @request PUT:/animation/{animation}
     */
    animationUpdate: (
      animation: Animation,
      data: PolyAnimation,
      params: RequestParams = {},
    ) =>
      this.request<PolyAnimation, Error>({
        path: `/animation/${animation}`,
        method: "PUT",
        body: data,
        type: ContentType.Json,
        format: "json",
        ...params,
      }),
  };
}
